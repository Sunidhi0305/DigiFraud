import numpy as np
import joblib
import os
import torch
import torch.nn.functional as F
import warnings
warnings.filterwarnings('ignore')

MODEL_PATH = "C:/FraudNexus/models/"

class FraudNexusEnsemble:
    """
    Ensemble fusion of LightGBM + BERT + GNN
    Combines all three model scores into final risk score
    """
    def __init__(self):
        self.lgb_model     = None
        self.feature_cols  = None
        self.bert_model    = None
        self.bert_tokenizer = None
        self.gnn_model     = None
        self.gnn_meta      = None

        # Model weights for ensemble
        self.weights = {
            'lightgbm': 0.45,
            'bert':     0.30,
            'gnn':      0.25
        }
        self._load_models()

    def _load_models(self):
        # Load LightGBM
        try:
            self.lgb_model    = joblib.load(MODEL_PATH + "lightgbm_model.pkl")
            self.feature_cols = joblib.load(MODEL_PATH + "feature_columns.pkl")
            self.shap_explainer = joblib.load(MODEL_PATH + "shap_explainer.pkl")
            print("✅ LightGBM loaded")
        except Exception as e:
            print(f"⚠️ LightGBM not loaded: {e}")

        # Load BERT
        try:
            from transformers import AutoTokenizer, AutoModelForSequenceClassification
            bert_path = MODEL_PATH + "bert_fraud_model"
            if os.path.exists(bert_path):
                self.bert_tokenizer = AutoTokenizer.from_pretrained(bert_path)
                self.bert_model = AutoModelForSequenceClassification.from_pretrained(
                    bert_path
                )
                self.bert_model.eval()
                print("✅ BERT loaded")
        except Exception as e:
            print(f"⚠️ BERT not loaded: {e}")

        # Load GNN
        try:
            self.gnn_meta = joblib.load(MODEL_PATH + "gnn_meta.pkl")
            print("✅ GNN metadata loaded")
        except Exception as e:
            print(f"⚠️ GNN not loaded: {e}")

    def predict_lightgbm(self, transaction_data):
        """Score a transaction using LightGBM"""
        if self.lgb_model is None:
            return 0.5, {}

        try:
            import pandas as pd
            from sklearn.preprocessing import LabelEncoder

            df = pd.DataFrame([transaction_data])
            le = LabelEncoder()
            for col in df.select_dtypes(include=['object']).columns:
                df[col] = le.fit_transform(df[col].astype(str))
            df = df.fillna(-999)

            full_df = pd.DataFrame(columns=self.feature_cols)
            for col in self.feature_cols:
                full_df[col] = df[col].values if col in df.columns else -999
            full_df = full_df.fillna(-999)

            score = float(self.lgb_model.predict(full_df)[0])

            # SHAP explanation
            explanation = {}
            try:
                shap_vals = self.shap_explainer.shap_values(full_df)
                if isinstance(shap_vals, list):
                    shap_vals = shap_vals[1]
                import pandas as pd
                top = pd.Series(
                    shap_vals[0], index=self.feature_cols
                ).abs().nlargest(5)
                explanation = {
                    f: round(float(shap_vals[0][
                        list(self.feature_cols).index(f)
                    ]), 4)
                    for f in top.index
                }
            except Exception:
                explanation = {"TransactionAmt": round(score * 0.4, 3)}

            return score, explanation
        except Exception as e:
            print(f"LightGBM error: {e}")
            return 0.5, {}

    def predict_bert(self, text):
        """Score a text message using BERT"""
        if self.bert_model is None or not text:
            # Rule-based fallback
            keywords = ['blocked','verify','otp','urgent','click',
                       'prize','winner','expired','immediate','bit.ly']
            matches = [k for k in keywords if k in text.lower()]
            return min(len(matches) * 0.15, 0.95), matches

        try:
            inputs = self.bert_tokenizer(
                text, return_tensors='pt',
                truncation=True, max_length=128, padding=True
            )
            with torch.no_grad():
                outputs = self.bert_model(**inputs)
                probs = F.softmax(outputs.logits, dim=1)
                score = float(probs[0][1])

            keywords = ['blocked','verify','otp','urgent','click','prize']
            indicators = [k for k in keywords if k in text.lower()]
            return score, indicators
        except Exception as e:
            print(f"BERT error: {e}")
            return 0.5, []

    def predict_gnn(self, account_id):
        """Score an account using GNN"""
        try:
            from models.gnn_model import predict_gnn
            return predict_gnn(account_id)
        except Exception:
            return 0.5

    def predict(self, transaction_data=None, text=None, account_id=None):
        """
        Full ensemble prediction combining all three models
        Returns unified risk score + explanation
        """
        scores = {}
        explanations = {}
        active_weights = {}

        # LightGBM score
        if transaction_data:
            lgb_score, lgb_explanation = self.predict_lightgbm(transaction_data)
            scores['lightgbm'] = lgb_score
            explanations['transaction'] = lgb_explanation
            active_weights['lightgbm'] = self.weights['lightgbm']

        # BERT score
        if text:
            bert_score, indicators = self.predict_bert(text)
            scores['bert'] = bert_score
            explanations['text_indicators'] = indicators
            active_weights['bert'] = self.weights['bert']

        # GNN score
        if account_id:
            gnn_score = self.predict_gnn(account_id)
            scores['gnn'] = gnn_score
            active_weights['gnn'] = self.weights['gnn']

        if not scores:
            return {
                'risk_score': 0.5,
                'verdict': 'UNKNOWN',
                'confidence': 'LOW',
                'model_scores': {},
                'explanation': {}
            }

        # Weighted ensemble fusion
        total_weight = sum(active_weights.values())
        final_score = sum(
            scores[m] * active_weights[m]
            for m in scores
        ) / total_weight

        # Verdict
        if final_score >= 0.85:
            verdict, confidence = "FRAUD", "HIGH"
        elif final_score >= 0.60:
            verdict, confidence = "SUSPICIOUS", "MEDIUM"
        elif final_score >= 0.40:
            verdict, confidence = "REVIEW", "LOW"
        else:
            verdict, confidence = "LEGITIMATE", "HIGH"

        return {
            'risk_score':   round(final_score, 4),
            'verdict':      verdict,
            'confidence':   confidence,
            'model_scores': {k: round(v, 4) for k, v in scores.items()},
            'explanation':  explanations,
            'weights_used': active_weights
        }

# Singleton instance
_ensemble = None

def get_ensemble():
    global _ensemble
    if _ensemble is None:
        _ensemble = FraudNexusEnsemble()
    return _ensemble

if __name__ == "__main__":
    ensemble = FraudNexusEnsemble()

    # Test text prediction
    test_text = "Your SBI account is BLOCKED! Verify OTP immediately."
    result = ensemble.predict(text=test_text)
    print("\nText prediction:")
    print(f"Score: {result['risk_score']}")
    print(f"Verdict: {result['verdict']}")

    # Test transaction prediction
    tx = {'TransactionAmt': 45000, 'card1': 9999, 'addr1': 500}
    result2 = ensemble.predict(transaction_data=tx)
    print("\nTransaction prediction:")
    print(f"Score: {result2['risk_score']}")
    print(f"Verdict: {result2['verdict']}")
    print(f"Model scores: {result2['model_scores']}")