import torch
from transformers import AutoTokenizer, AutoModelForSequenceClassification
from torch.utils.data import Dataset, DataLoader
import torch.nn.functional as F
import joblib
import os
import pandas as pd
import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, accuracy_score
import warnings
warnings.filterwarnings('ignore')

MODEL_PATH = "C:/FraudNexus/models/"
os.makedirs(MODEL_PATH, exist_ok=True)

# ── SMS/Email fraud dataset (built-in samples + UCI SMS Spam)
FRAUD_SAMPLES = [
    ("Your SBI account is blocked! Click here to verify OTP immediately or lose access.", 1),
    ("URGENT: Your HDFC account will be suspended. Verify now at hdfc-secure.xyz", 1),
    ("Dear customer, your UPI limit expired. Enter card details to renew: bit.ly/xxx", 1),
    ("Your account has been compromised. Call 1800-XXX-XXXX and share your PIN.", 1),
    ("Congratulations! You won Rs 50,000. Click here to claim your prize now!", 1),
    ("ALERT: Unauthorized login detected. Verify identity at sbi-secure.net immediately.", 1),
    ("Your KYC is expired. Update now or account will be blocked: kyc-update.xyz", 1),
    ("Send OTP to confirm Rs 45000 transfer. If not you, call 1800XXXXXX now.", 1),
    ("Your debit card is blocked. To unblock click: http://bit.ly/unblock-card", 1),
    ("Income Tax refund of Rs 15,420 approved. Submit bank details: incometax-refund.co", 1),
    ("FREE MSG: You have won a Nokia 3310. Call 09061743810 to claim your prize.", 1),
    ("WINNER!! As a valued network customer you have been selected to receive a prize.", 1),
    ("Had your mobile 11 months or more? You are entitled to update to the latest colour.", 1),
    ("Urgent! Please call 09066612661 from landline. Your £500 guaranteed cash prize.", 1),
    ("You have won a guaranteed £1000 cash or a £2000 prize. To claim call 09050000327.", 1),
    ("Your OTP for SBI transaction is 847291. Valid for 10 minutes. Do not share.", 0),
    ("Your HDFC Bank account has been credited with Rs 5000 on 15-Mar-2026.", 0),
    ("Your UPI transaction of Rs 500 to Swiggy is successful. Ref: TXN123456.", 0),
    ("OTP for your Paytm login is 293847. This OTP is valid for 5 minutes.", 0),
    ("Your order #ORD123 has been shipped and will arrive by tomorrow.", 0),
    ("Thank you for using SBI YONO. Your session has been logged out successfully.", 0),
    ("Your electricity bill payment of Rs 1200 is confirmed. Thank you.", 0),
    ("Hi, are you free for lunch tomorrow? Let me know!", 0),
    ("Meeting rescheduled to 3pm. Please confirm your attendance.", 0),
    ("Your Amazon order has been delivered. Rate your experience.", 0),
    ("Reminder: Your appointment is scheduled for tomorrow at 10am.", 0),
    ("Your flight PNR is ABC123. Check-in opens 24 hours before departure.", 0),
    ("Your monthly statement is ready. Login to view your account summary.", 0),
]

class FraudTextDataset(Dataset):
    def __init__(self, texts, labels, tokenizer, max_length=128):
        self.texts = texts
        self.labels = labels
        self.tokenizer = tokenizer
        self.max_length = max_length

    def __len__(self):
        return len(self.texts)

    def __getitem__(self, idx):
        encoding = self.tokenizer(
            self.texts[idx],
            truncation=True,
            padding='max_length',
            max_length=self.max_length,
            return_tensors='pt'
        )
        return {
            'input_ids': encoding['input_ids'].squeeze(),
            'attention_mask': encoding['attention_mask'].squeeze(),
            'label': torch.tensor(self.labels[idx], dtype=torch.long)
        }

def train_bert():
    print("Loading BERT tokenizer and model...")
    model_name = "distilbert-base-uncased"
    tokenizer = AutoTokenizer.from_pretrained(model_name)
    model = AutoModelForSequenceClassification.from_pretrained(
        model_name, num_labels=2
    )

    texts = [s[0] for s in FRAUD_SAMPLES]
    labels = [s[1] for s in FRAUD_SAMPLES]

    # Augment dataset by repeating
    texts = texts * 10
    labels = labels * 10

    X_train, X_test, y_train, y_test = train_test_split(
        texts, labels, test_size=0.2, random_state=42
    )

    train_dataset = FraudTextDataset(X_train, y_train, tokenizer)
    test_dataset = FraudTextDataset(X_test, y_test, tokenizer)

    train_loader = DataLoader(train_dataset, batch_size=8, shuffle=True)
    test_loader = DataLoader(test_dataset, batch_size=8)

    optimizer = torch.optim.AdamW(model.parameters(), lr=2e-5)
    device = torch.device('cpu')
    model.to(device)

    print("Training BERT model...")
    model.train()
    for epoch in range(3):
        total_loss = 0
        for batch in train_loader:
            optimizer.zero_grad()
            input_ids = batch['input_ids'].to(device)
            attention_mask = batch['attention_mask'].to(device)
            labels_batch = batch['label'].to(device)

            outputs = model(
                input_ids=input_ids,
                attention_mask=attention_mask,
                labels=labels_batch
            )
            loss = outputs.loss
            loss.backward()
            optimizer.step()
            total_loss += loss.item()

        print(f"Epoch {epoch+1}/3 - Loss: {total_loss/len(train_loader):.4f}")

    # Evaluate
    model.eval()
    all_preds, all_labels = [], []
    with torch.no_grad():
        for batch in test_loader:
            input_ids = batch['input_ids'].to(device)
            attention_mask = batch['attention_mask'].to(device)
            outputs = model(input_ids=input_ids, attention_mask=attention_mask)
            preds = torch.argmax(outputs.logits, dim=1)
            all_preds.extend(preds.cpu().numpy())
            all_labels.extend(batch['label'].numpy())

    print(f"\nAccuracy: {accuracy_score(all_labels, all_preds):.4f}")
    print(classification_report(all_labels, all_preds,
          target_names=['Legitimate', 'Fraud']))

    # Save
    model.save_pretrained(MODEL_PATH + "bert_fraud_model")
    tokenizer.save_pretrained(MODEL_PATH + "bert_fraud_model")
    print("✅ BERT model saved!")

def predict_text(text):
    tokenizer = AutoTokenizer.from_pretrained(MODEL_PATH + "bert_fraud_model")
    model = AutoModelForSequenceClassification.from_pretrained(
        MODEL_PATH + "bert_fraud_model"
    )
    model.eval()
    inputs = tokenizer(
        text, return_tensors='pt',
        truncation=True, max_length=128, padding=True
    )
    with torch.no_grad():
        outputs = model(**inputs)
        probs = F.softmax(outputs.logits, dim=1)
        fraud_prob = probs[0][1].item()
    return fraud_prob

if __name__ == "__main__":
    train_bert()
    test_text = "Your SBI account is blocked! Click here to verify OTP immediately."
    score = predict_text(test_text)
    print(f"\nTest prediction: {score:.4f} ({'FRAUD' if score > 0.5 else 'LEGITIMATE'})")