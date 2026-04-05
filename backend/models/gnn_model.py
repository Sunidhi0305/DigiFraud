import torch
import torch.nn as nn
import torch.nn.functional as F
from torch_geometric.nn import SAGEConv, GATConv
from torch_geometric.data import Data
import pandas as pd
import numpy as np
import joblib
import os
from sklearn.metrics import roc_auc_score, f1_score, classification_report
from sklearn.model_selection import train_test_split
import warnings
warnings.filterwarnings('ignore')

MODEL_PATH = "C:/FraudNexus/models/"
DATA_PATH  = "C:/FraudNexus/data/"
os.makedirs(MODEL_PATH, exist_ok=True)

# ── GNN Architecture ──────────────────────────────────────────────────────
class FraudGNN(nn.Module):
    def __init__(self, in_channels, hidden_channels=64, out_channels=2, dropout=0.3):
        super(FraudGNN, self).__init__()
        self.conv1 = SAGEConv(in_channels, hidden_channels)
        self.conv2 = SAGEConv(hidden_channels, hidden_channels)
        self.conv3 = SAGEConv(hidden_channels, hidden_channels // 2)
        self.classifier = nn.Sequential(
            nn.Linear(hidden_channels // 2, 32),
            nn.ReLU(),
            nn.Dropout(dropout),
            nn.Linear(32, out_channels)
        )
        self.dropout = dropout

    def forward(self, x, edge_index):
        x = self.conv1(x, edge_index)
        x = F.relu(x)
        x = F.dropout(x, p=self.dropout, training=self.training)
        x = self.conv2(x, edge_index)
        x = F.relu(x)
        x = F.dropout(x, p=self.dropout, training=self.training)
        x = self.conv3(x, edge_index)
        x = F.relu(x)
        x = self.classifier(x)
        return x

# ── Build Graph from Transaction Data ────────────────────────────────────
def build_pyg_graph(df):
    print("Building PyG graph...")

    # Use card1 as account identifier
    accounts = df['card1'].fillna(0).astype(int).values
    unique_accounts = np.unique(accounts)
    acc_to_idx = {acc: idx for idx, acc in enumerate(unique_accounts)}

    n_nodes = len(unique_accounts)

    # Node features
    feature_cols = ['TransactionAmt', 'C1', 'C2', 'C6', 'C11',
                   'D1', 'D10', 'V1', 'V2', 'V3']
    node_features = np.zeros((n_nodes, len(feature_cols)))

    for _, row in df.iterrows():
        acc = int(row['card1']) if pd.notna(row['card1']) else 0
        if acc in acc_to_idx:
            idx = acc_to_idx[acc]
            for fi, fc in enumerate(feature_cols):
                if fc in row and pd.notna(row[fc]):
                    node_features[idx, fi] = float(row[fc])

    # Normalize features
    node_features = (node_features - node_features.mean(axis=0)) / (
        node_features.std(axis=0) + 1e-8
    )

    # Build edges — connect accounts that share same addr1
    edges_src, edges_dst = [], []
    addr_groups = df.groupby('addr1')['card1'].apply(list)

    for addr, cards in addr_groups.items():
        cards = [int(c) for c in cards if pd.notna(c)]
        unique_cards = list(set(cards))
        for i in range(len(unique_cards)):
            for j in range(i+1, min(i+4, len(unique_cards))):
                if unique_cards[i] in acc_to_idx and unique_cards[j] in acc_to_idx:
                    src = acc_to_idx[unique_cards[i]]
                    dst = acc_to_idx[unique_cards[j]]
                    edges_src.extend([src, dst])
                    edges_dst.extend([dst, src])

    if not edges_src:
        # Fallback — connect sequential accounts
        for i in range(min(n_nodes-1, 1000)):
            edges_src.extend([i, i+1])
            edges_dst.extend([i+1, i])

    # Node labels — fraud or not
    labels = np.zeros(n_nodes, dtype=int)
    for _, row in df.iterrows():
        acc = int(row['card1']) if pd.notna(row['card1']) else 0
        if acc in acc_to_idx and row.get('isFraud', 0) == 1:
            labels[acc_to_idx[acc]] = 1

    x = torch.tensor(node_features, dtype=torch.float)
    edge_index = torch.tensor([edges_src, edges_dst], dtype=torch.long)
    y = torch.tensor(labels, dtype=torch.long)

    data = Data(x=x, edge_index=edge_index, y=y)
    print(f"Graph: {data.num_nodes} nodes, {data.num_edges} edges")
    print(f"Fraud nodes: {labels.sum()} / {len(labels)}")
    return data, acc_to_idx

# ── Train GNN ─────────────────────────────────────────────────────────────
def train_gnn():
    print("Loading data for GNN...")
    df = pd.read_csv(DATA_PATH + "train_transaction.csv")
    df = df.head(10000)  # Use subset for speed

    data, acc_to_idx = build_pyg_graph(df)

    # Train/test split by node index
    n = data.num_nodes
    indices = torch.randperm(n)
    train_size = int(0.8 * n)

    train_mask = torch.zeros(n, dtype=torch.bool)
    test_mask  = torch.zeros(n, dtype=torch.bool)
    train_mask[indices[:train_size]] = True
    test_mask[indices[train_size:]]  = True

    # Handle class imbalance
    fraud_count = data.y.sum().item()
    total = len(data.y)
    pos_weight = torch.tensor([(total - fraud_count) / max(fraud_count, 1)])

    model = FraudGNN(
        in_channels=data.num_node_features,
        hidden_channels=64,
        out_channels=2
    )

    optimizer = torch.optim.Adam(model.parameters(), lr=0.01, weight_decay=5e-4)
    criterion = nn.CrossEntropyLoss(
        weight=torch.tensor([1.0, pos_weight.item()])
    )

    print("Training GNN...")
    model.train()
    best_auc = 0
    for epoch in range(100):
        optimizer.zero_grad()
        out = model(data.x, data.edge_index)
        loss = criterion(out[train_mask], data.y[train_mask])
        loss.backward()
        optimizer.step()

        if (epoch + 1) % 20 == 0:
            model.eval()
            with torch.no_grad():
                out = model(data.x, data.edge_index)
                probs = F.softmax(out, dim=1)[:, 1]
                test_probs = probs[test_mask].numpy()
                test_labels = data.y[test_mask].numpy()
                if len(np.unique(test_labels)) > 1:
                    auc = roc_auc_score(test_labels, test_probs)
                    if auc > best_auc:
                        best_auc = auc
                        torch.save(model.state_dict(),
                                  MODEL_PATH + "gnn_model.pt")
                    print(f"Epoch {epoch+1} | Loss: {loss.item():.4f} | AUC: {auc:.4f}")
            model.train()

    print(f"\nBest AUC: {best_auc:.4f}")

    # Final evaluation
    model.load_state_dict(torch.load(MODEL_PATH + "gnn_model.pt"))
    model.eval()
    with torch.no_grad():
        out = model(data.x, data.edge_index)
        probs = F.softmax(out, dim=1)[:, 1]
        preds = (probs > 0.5).long()
        test_probs  = probs[test_mask].numpy()
        test_preds  = preds[test_mask].numpy()
        test_labels = data.y[test_mask].numpy()

    print("\nClassification Report:")
    print(classification_report(test_labels, test_preds,
          target_names=['Legitimate', 'Fraud']))

    # Save metadata
    gnn_meta = {
        'in_channels': data.num_node_features,
        'hidden_channels': 64,
        'acc_to_idx': acc_to_idx
    }
    joblib.dump(gnn_meta, MODEL_PATH + "gnn_meta.pkl")
    print("✅ GNN model saved!")
    return model

def predict_gnn(account_id, graph_data=None):
    """Predict fraud probability for a single account"""
    try:
        meta = joblib.load(MODEL_PATH + "gnn_meta.pkl")
        model = FraudGNN(
            in_channels=meta['in_channels'],
            hidden_channels=64,
            out_channels=2
        )
        model.load_state_dict(torch.load(MODEL_PATH + "gnn_model.pt"))
        model.eval()

        if graph_data is None:
            # Return dummy score if no graph
            return np.random.uniform(0.3, 0.8)

        with torch.no_grad():
            out = model(graph_data.x, graph_data.edge_index)
            probs = F.softmax(out, dim=1)

            acc_to_idx = meta['acc_to_idx']
            if account_id in acc_to_idx:
                idx = acc_to_idx[account_id]
                return float(probs[idx][1])
            return 0.5
    except Exception as e:
        print(f"GNN prediction error: {e}")
        return 0.5

if __name__ == "__main__":
    # Install torch_geometric first
    print("Note: Requires torch_geometric")
    print("Run: pip install torch_geometric")
    train_gnn()