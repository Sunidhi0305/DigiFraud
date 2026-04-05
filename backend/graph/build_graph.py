import networkx as nx
import pandas as pd
import numpy as np
import joblib
import os
import json
from community import best_partition
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

MODEL_PATH = "C:/FraudNexus/models/"
DATA_PATH = "C:/FraudNexus/data/"
os.makedirs(MODEL_PATH, exist_ok=True)

def build_fraud_graph(df_sample=None):
    print("Building fraud graph...")

    if df_sample is None:
        df = pd.read_csv(DATA_PATH + "train_transaction.csv")
        df = df.head(5000)
    else:
        df = df_sample

    G = nx.Graph()

    for _, row in df.iterrows():
        tx_id = f"TX_{row['TransactionID']}"
        acc_id = f"ACC_{str(row.get('card1', 'unknown'))}"
        is_fraud = bool(row.get('isFraud', 0))

        G.add_node(tx_id, type='transaction',
                   amount=float(row.get('TransactionAmt', 0)),
                   is_fraud=is_fraud)
        G.add_node(acc_id, type='account', is_fraud=is_fraud)
        G.add_edge(tx_id, acc_id, edge_type='MADE_BY')

        if pd.notna(row.get('addr1')):
            addr_id = f"ADDR_{int(row['addr1'])}"
            G.add_node(addr_id, type='address', is_fraud=False)
            G.add_edge(acc_id, addr_id, edge_type='LIVES_AT')

        if pd.notna(row.get('P_emaildomain')):
            email_id = f"EMAIL_{row['P_emaildomain']}"
            G.add_node(email_id, type='email', is_fraud=False)
            G.add_edge(acc_id, email_id, edge_type='USES_EMAIL')

    print(f"Graph: {G.number_of_nodes()} nodes, {G.number_of_edges()} edges")
    joblib.dump(G, MODEL_PATH + "fraud_graph.pkl")
    print("✅ Graph saved!")
    return G

def detect_fraud_rings(G):
    print("Detecting fraud rings...")
    undirected = G.copy()
    components = list(nx.connected_components(undirected))
    fraud_rings = []

    for i, component in enumerate(components):
        if len(component) < 3:
            continue
        subgraph = undirected.subgraph(component)
        fraud_nodes = [n for n in component
                      if undirected.nodes[n].get('is_fraud', False)]
        if len(fraud_nodes) >= 2:
            ring = {
                'ring_id': f"R-{i:03d}",
                'nodes': list(component),
                'fraud_nodes': fraud_nodes,
                'size': len(component),
                'fraud_count': len(fraud_nodes),
                'density': nx.density(subgraph)
            }
            fraud_rings.append(ring)

    fraud_rings.sort(key=lambda x: x['fraud_count'], reverse=True)
    print(f"Found {len(fraud_rings)} fraud rings")

    with open(MODEL_PATH + "fraud_rings.json", 'w') as f:
        json.dump(fraud_rings[:50], f, indent=2)

    print("✅ Fraud rings saved!")
    return fraud_rings

def get_graph_data_for_viz(ring_id=None, limit=50):
    G = joblib.load(MODEL_PATH + "fraud_graph.pkl")
    with open(MODEL_PATH + "fraud_rings.json") as f:
        rings = json.load(f)

    if ring_id and rings:
        ring = next((r for r in rings if r['ring_id'] == ring_id), rings[0])
    elif rings:
        ring = rings[0]
    else:
        nodes = list(G.nodes(data=True))[:limit]
        edges = list(G.edges())[:limit]
        return format_graph(G, [n[0] for n in nodes], edges)

    nodes = ring['nodes'][:limit]
    subgraph = G.subgraph(nodes)
    return format_graph(G, nodes, list(subgraph.edges()))

def format_graph(G, nodes, edges):
    node_data = []
    for n in nodes:
        attrs = G.nodes[n]
        node_data.append({
            'id': n,
            'type': attrs.get('type', 'unknown'),
            'is_fraud': attrs.get('is_fraud', False),
            'amount': attrs.get('amount', 0)
        })

    edge_data = [{'source': u, 'target': v} for u, v in edges
                 if u in nodes and v in nodes]

    return {'nodes': node_data, 'edges': edge_data}

if __name__ == "__main__":
    G = build_fraud_graph()
    rings = detect_fraud_rings(G)
    if rings:
        print(f"\nTop ring: {rings[0]['ring_id']}")
        print(f"Size: {rings[0]['size']} nodes")
        print(f"Fraud nodes: {rings[0]['fraud_count']}")