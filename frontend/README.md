# FraudNexus
## Cross-Channel Fraud Ring Intelligence Platform

**Major Project Stage II | CD755PC | MGIT 2025-2026**
**K Sunidhi Reddy (22261A6729) | Vasam Dharani Sree (22261A6761)**

---

## Overview
FraudNexus detects coordinated fraud rings across email, SMS, 
and transactions using GNN + LightGBM + BERT ensemble.

## Quick Start

### 1. Train Models
```bash
python backend/models/train_lightgbm.py
python backend/models/bert_classifier.py
python backend/models/gnn_model.py
python backend/graph/build_graph.py
python backend/graph/ring_detection.py
```

### 2. Start Backend
```bash
cd backend
uvicorn main:app --reload --port 8000
```

### 3. Start Frontend
```bash
cd frontend
npm start
```

### 4. Open Browser
```
http://localhost:3000
```

## Tech Stack
- **ML**: LightGBM, BERT, GraphSAGE GNN
- **Graph**: Neo4j, NetworkX
- **Backend**: FastAPI, SHAP
- **Frontend**: React, D3.js
- **Deploy**: Docker Compose

## API Endpoints
- `POST /predict` — Transaction fraud score
- `POST /predict/text` — SMS/Email fraud score  
- `GET /rings` — All detected fraud rings
- `GET /graph` — Graph visualization data
- `GET /stats` — System statistics
```

---

## What You Now Have — Complete
```
✅ LightGBM          — train_lightgbm.py
✅ BERT              — bert_classifier.py
✅ GNN               — gnn_model.py        (Part 2)
✅ Ensemble Fusion   — ensemble.py         (Part 2)
✅ Graph Builder     — build_graph.py
✅ Ring DNA          — ring_detection.py   (Part 2)
✅ Explainability    — explainability.py   (Part 2)
✅ FastAPI Backend   — main.py
✅ React Dashboard   — App.js + App.css
✅ D3 Graph          — GraphViz.js
✅ Ring DNA UI       — RingDNA.js          (Part 2)
✅ Explain Panel     — ExplainPanel.js     (Part 2)
✅ Docker Setup      — docker-compose.yml
✅ README            — README.md           (Part 2)