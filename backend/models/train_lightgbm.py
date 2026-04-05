import pandas as pd
import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import LabelEncoder
from sklearn.metrics import roc_auc_score, classification_report
import lightgbm as lgb
import joblib
import shap
import os
import warnings
warnings.filterwarnings('ignore')

print("Loading data...")
DATA_PATH = "C:/FraudNexus/data/"
MODEL_PATH = "C:/FraudNexus/models/"
os.makedirs(MODEL_PATH, exist_ok=True)

# Load data
train_tx = pd.read_csv(DATA_PATH + "train_transaction.csv")
train_id = pd.read_csv(DATA_PATH + "train_identity.csv")

print(f"Transactions: {train_tx.shape}")
print(f"Identity: {train_id.shape}")

# Merge
df = train_tx.merge(train_id, on='TransactionID', how='left')
print(f"Merged shape: {df.shape}")

# Target
target = 'isFraud'
y = df[target]

print(f"Fraud rate: {y.mean()*100:.2f}%")

# Drop unnecessary columns
drop_cols = ['TransactionID', 'TransactionDT', target]
X = df.drop(columns=drop_cols)

# Encode categoricals
cat_cols = X.select_dtypes(include=['object']).columns.tolist()
print(f"Encoding {len(cat_cols)} categorical columns...")

le = LabelEncoder()
for col in cat_cols:
    X[col] = X[col].fillna('missing')
    X[col] = le.fit_transform(X[col].astype(str))

# Fill missing values
X = X.fillna(-999)

# Train test split
print("Splitting data...")
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, random_state=42, stratify=y
)

print(f"Train size: {X_train.shape}")
print(f"Test size: {X_test.shape}")

# LightGBM parameters
params = {
    'objective': 'binary',
    'metric': 'auc',
    'boosting_type': 'gbdt',
    'num_leaves': 256,
    'learning_rate': 0.05,
    'feature_fraction': 0.8,
    'bagging_fraction': 0.8,
    'bagging_freq': 5,
    'min_child_samples': 20,
    'scale_pos_weight': 10,  # handles class imbalance
    'verbose': -1,
    'n_jobs': -1,
}

print("\nTraining LightGBM model...")
train_data = lgb.Dataset(X_train, label=y_train)
valid_data = lgb.Dataset(X_test, label=y_test, reference=train_data)

callbacks = [
    lgb.early_stopping(stopping_rounds=50, verbose=True),
    lgb.log_evaluation(period=100)
]

model = lgb.train(
    params,
    train_data,
    num_boost_round=1000,
    valid_sets=[valid_data],
    callbacks=callbacks
)

# Evaluate
print("\nEvaluating model...")
y_pred = model.predict(X_test)
auc = roc_auc_score(y_test, y_pred)
print(f"\n{'='*40}")
print(f"AUC-ROC Score: {auc:.4f}")
print(f"{'='*40}")

y_pred_binary = (y_pred > 0.5).astype(int)
print("\nClassification Report:")
print(classification_report(y_test, y_pred_binary))

# Save model
print("\nSaving model...")
joblib.dump(model, MODEL_PATH + "lightgbm_model.pkl")
joblib.dump(list(X.columns), MODEL_PATH + "feature_columns.pkl")
print(f"Model saved to {MODEL_PATH}")

# SHAP values for explainability
print("\nComputing SHAP values (sample of 100)...")
explainer = shap.TreeExplainer(model)
shap_sample = X_test.iloc[:100]
shap_values = explainer.shap_values(shap_sample)

joblib.dump(explainer, MODEL_PATH + "shap_explainer.pkl")
print("SHAP explainer saved.")

# Feature importance
print("\nTop 15 Most Important Features:")
importance = pd.DataFrame({
    'feature': X.columns,
    'importance': model.feature_importance(importance_type='gain')
}).sort_values('importance', ascending=False)
print(importance.head(15).to_string(index=False))

print("\n✅ Day 1 Complete — LightGBM model trained and saved!")