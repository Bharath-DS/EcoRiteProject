# Q-Fleet AI — Architecture Reference

**Title:** Quantum-Inspired Multi-Objective Optimization for ML-Based Fuel-Efficient Delivery Fleet Routing

## Tech Stack
- **Frontend:** React (Vite), Tailwind CSS, Leaflet (route maps), Chart.js (metric comparisons)
- **Backend:** FastAPI (Python 3.10+), Pydantic v2, SQLAlchemy + SQLite
- **ML & Optimization:** scikit-learn / XGBoost (`ml/model.pkl`), NumPy / Pandas (classical QPSO & Nearest-Neighbor baseline)

## Directory Layout
```text
/
├── ARCHITECTURE.md
├── backend/
│   ├── main.py                  # FastAPI app, CORS, DB init, router mount
│   ├── models.py                # SQLAlchemy models & SQLite session
│   ├── schemas.py               # Pydantic request/response schemas
│   ├── requirements.txt
│   ├── routes/
│   │   ├── fleet.py             # Vehicle & delivery order CRUD endpoints
│   │   └── optimize.py          # End-to-end optimization & history endpoints
│   └── services/
│       ├── preprocessing.py     # Vehicle-route feature engineering
│       ├── fuel_ml.py           # Pre-trained ML fuel inference wrapper
│       ├── cost_emissions.py    # Fuel cost & CO2 calculator
│       ├── baseline.py          # Nearest-Neighbor constrained routing
│       ├── qpso.py              # Classical QPSO multi-objective optimizer
│       └── evaluator.py         # Baseline vs. QPSO metrics comparison
├── ml/
│   └── train.py                 # Offline dataset prep, training & model.pkl export
└── frontend/                    # Vite + React + Tailwind scaffold
```

## End-to-End Execution Pipeline
1. **Input & Validation (`routes/fleet.py`, `schemas.py`, `models.py`):** Fleet manager submits vehicles (`vehicle_type`, `curb_weight_kg`, `capacity_kg`, `fuel_type`) and delivery orders (`lat`, `lng`, `cargo_load_kg`, `deadline_min`); FastAPI validates and persists them in SQLite (`q_fleet.db`).
2. **Preprocessing (`services/preprocessing.py`):** Computes pairwise distances/travel times from depot and between stops, and builds candidate vehicle-route feature vectors (`distance_km`, `load_kg`, `avg_speed_kmh`, `traffic_factor`, vehicle specs).
3. **ML Fuel Prediction (`services/fuel_ml.py`):** Loads `ml/model.pkl` once and predicts fuel consumption (liters) for candidate vehicle-route segments.
4. **Cost & Emissions (`services/cost_emissions.py`):** Converts predicted fuel into monetary cost and CO2 emissions (kg) using fuel-type pricing and emission factors.
5. **Baseline Routing (`services/baseline.py`):** Runs Nearest-Neighbor (NN) heuristic under capacity and deadline constraints to produce baseline routes and reference KPIs.
6. **QPSO Optimization (`services/qpso.py`):** Runs classical Quantum-behaved Particle Swarm Optimization minimizing weighted/multi-objective fitness (fuel cost, CO2, total distance, late penalties) under constraints; returns the best feasible plan and Pareto front.
7. **Evaluation & Persistence (`services/evaluator.py`, `routes/optimize.py`):** Compares Baseline vs. QPSO metrics (% savings across fuel, cost, CO2, distance, delays), stores the `OptimizationRun` record in SQLite, and returns JSON for maps, charts, and CSV export.

## Core API Endpoints (Planned)
- `GET /health` — Service health check
- `POST /api/fleet/vehicles`, `GET /api/fleet/vehicles` — Manage fleet vehicles
- `POST /api/fleet/orders`, `GET /api/fleet/orders` — Manage delivery orders
- `POST /api/optimize/run` — Execute full pipeline (steps 2–7) for selected vehicles/orders
- `GET /api/optimize/runs`, `GET /api/optimize/runs/{run_id}` — Fetch stored optimization comparisons
