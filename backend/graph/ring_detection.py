import networkx as nx
import numpy as np
import joblib
import json
import os
from collections import defaultdict
import warnings
warnings.filterwarnings('ignore')

MODEL_PATH = "C:/FraudNexus/models/"

class RingDNA:
    """
    Fraud Ring DNA Fingerprinting Algorithm
    Identifies and tracks coordinated fraud rings
    """
    def __init__(self):
        self.known_rings = {}
        self.ring_db_path = MODEL_PATH + "ring_dna_database.json"
        self._load_ring_db()

    def _load_ring_db(self):
        if os.path.exists(self.ring_db_path):
            with open(self.ring_db_path) as f:
                self.known_rings = json.load(f)

    def _save_ring_db(self):
        with open(self.ring_db_path, 'w') as f:
            json.dump(self.known_rings, f, indent=2)

    def compute_dna(self, G, component):
        """
        Compute DNA fingerprint for a fraud ring
        DNA = structural motif + timing + geographic spread
        """
        subgraph = G.subgraph(component)

        # Structural features
        n_nodes = subgraph.number_of_nodes()
        n_edges = subgraph.number_of_edges()
        density = nx.density(subgraph)

        # Degree distribution
        degrees = [d for _, d in subgraph.degree()]
        avg_degree = np.mean(degrees) if degrees else 0
        max_degree = max(degrees) if degrees else 0

        # Node type distribution
        node_types = defaultdict(int)
        fraud_count = 0
        for node in component:
            ntype = G.nodes[node].get('type', 'unknown')
            node_types[ntype] += 1
            if G.nodes[node].get('is_fraud', False):
                fraud_count += 1

        # Clustering coefficient
        try:
            clustering = nx.average_clustering(subgraph)
        except Exception:
            clustering = 0.0

        dna = {
            'n_nodes':      n_nodes,
            'n_edges':      n_edges,
            'density':      round(density, 4),
            'avg_degree':   round(avg_degree, 4),
            'max_degree':   max_degree,
            'clustering':   round(clustering, 4),
            'fraud_ratio':  round(fraud_count / max(n_nodes, 1), 4),
            'node_types':   dict(node_types),
            'fraud_count':  fraud_count,
        }
        return dna

    def compute_dna_similarity(self, dna1, dna2):
        """
        Compare two ring DNAs — returns similarity score 0-1
        """
        features = ['density', 'avg_degree', 'clustering', 'fraud_ratio']
        similarities = []

        for feat in features:
            v1 = dna1.get(feat, 0)
            v2 = dna2.get(feat, 0)
            max_val = max(abs(v1), abs(v2), 0.001)
            sim = 1 - abs(v1 - v2) / max_val
            similarities.append(max(0, sim))

        # Size similarity
        size_sim = 1 - abs(
            dna1.get('n_nodes', 0) - dna2.get('n_nodes', 0)
        ) / max(dna1.get('n_nodes', 1), dna2.get('n_nodes', 1), 1)
        similarities.append(max(0, size_sim))

        return round(np.mean(similarities), 4)

    def match_ring(self, new_dna, threshold=0.80):
        """
        Match new ring against known ring database
        Returns matching ring ID if found
        """
        best_match = None
        best_sim = 0

        for ring_id, ring_data in self.known_rings.items():
            known_dna = ring_data.get('dna', {})
            sim = self.compute_dna_similarity(new_dna, known_dna)
            if sim > best_sim:
                best_sim = sim
                best_match = ring_id

        if best_sim >= threshold:
            return best_match, best_sim
        return None, best_sim

    def register_ring(self, ring_id, component, G, dna):
        """Register a new fraud ring in the database"""
        self.known_rings[ring_id] = {
            'ring_id':    ring_id,
            'dna':        dna,
            'nodes':      list(component)[:20],
            'size':       len(component),
            'first_seen': '2026-03-30',
        }
        self._save_ring_db()

    def analyze_rings(self, G):
        """
        Full ring analysis pipeline:
        1. Community detection
        2. DNA fingerprinting
        3. Cross-ring matching
        4. Coordinator detection
        """
        print("Running Ring DNA Analysis...")
        results = []

        # Connected components as ring candidates
        components = list(nx.connected_components(G))
        print(f"Found {len(components)} components")

        for i, component in enumerate(components):
            if len(component) < 3:
                continue

            subgraph = G.subgraph(component)
            fraud_nodes = [
                n for n in component
                if G.nodes[n].get('is_fraud', False)
            ]

            if len(fraud_nodes) < 2:
                continue

            # Compute DNA
            dna = self.compute_dna(G, component)
            ring_id = f"R-{i:03d}"

            # Match against known rings
            matched_id, similarity = self.match_ring(dna)

            if matched_id:
                status = "RECURRING"
                matched_ring = matched_id
            else:
                status = "NEW"
                matched_ring = None
                self.register_ring(ring_id, component, G, dna)

            # Find ring coordinator
            # (node with highest betweenness = organizer)
            coordinator = None
            try:
                betweenness = nx.betweenness_centrality(subgraph)
                coordinator = max(betweenness, key=betweenness.get)
            except Exception:
                coordinator = fraud_nodes[0] if fraud_nodes else None

            ring_result = {
                'ring_id':      ring_id,
                'status':       status,
                'matched_ring': matched_ring,
                'similarity':   similarity,
                'dna':          dna,
                'nodes':        list(component)[:20],
                'fraud_nodes':  fraud_nodes[:10],
                'coordinator':  coordinator,
                'size':         len(component),
                'fraud_count':  len(fraud_nodes),
                'density':      dna['density'],
            }
            results.append(ring_result)

        results.sort(key=lambda x: x['fraud_count'], reverse=True)

        # Save results
        with open(MODEL_PATH + "fraud_rings.json", 'w') as f:
            json.dump(results[:100], f, indent=2)

        print(f"✅ Analyzed {len(results)} fraud rings")
        print(f"   New rings: {sum(1 for r in results if r['status']=='NEW')}")
        print(f"   Recurring: {sum(1 for r in results if r['status']=='RECURRING')}")
        return results

def run_ring_detection():
    print("Loading graph...")
    try:
        G = joblib.load(MODEL_PATH + "fraud_graph.pkl")
    except Exception:
        print("Graph not found. Run build_graph.py first.")
        return

    detector = RingDNA()
    rings = detector.analyze_rings(G)

    if rings:
        top = rings[0]
        print(f"\nTop Ring: {top['ring_id']}")
        print(f"Status: {top['status']}")
        print(f"Size: {top['size']} nodes")
        print(f"Fraud nodes: {top['fraud_count']}")
        print(f"Coordinator: {top['coordinator']}")
        print(f"DNA: {top['dna']}")

    return rings

if __name__ == "__main__":
    run_ring_detection()