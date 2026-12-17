<<<<<<< HEAD
# Q-Fleet AI

**Quantum-Inspired Multi-Objective Optimization for ML-Based Fuel-Efficient Delivery Fleet Routing**

Q-Fleet AI solves the Capacitated Vehicle Routing Problem with Deadlines (CVRP) by combining an **XGBoost segment fuel prediction model** with **classical Quantum-behaved Particle Swarm Optimization (QPSO)**, benchmarked against a **Nearest-Neighbor (NN)** baseline.

---

## Features

- **ML-Based Fuel Prediction:** Trained XGBoost pipeline (`ml/model.pkl`) predicting per-segment fuel burn from distance, vehicle type, curb weight, dynamic remaining cargo load, speed, traffic factor, and fuel type.
- **Classical QPSO Multi-Objective Optimizer:** Optimizes vehicle assignments and stop sequences simultaneously to minimize fuel cost, CO₂ emissions, total distance, and late-delivery penalties while enforcing vehicle capacity constraints.
- **Nearest-Neighbor Baseline & Comparison:** Side-by-side KPI savings, Chart.js bar + Pareto front scatter charts, stop-by-stop payload & ETA timelines, and CSV export.
- **Interactive Navigation Map:** Leaflet map with place-name search (OpenStreetMap Nominatim), click-to-pin Depot/Stops, detailed stop telemetry popups, and animated directional truck navigation playback.
- **Local Persistence:** FastAPI + SQLAlchemy + SQLite (`q_fleet.db`) for vehicles, delivery orders, and optimization run history.

---

## Tech Stack

- **Frontend:** React 18 (Vite), Tailwind CSS, Leaflet (`react-leaflet`), Chart.js (`react-chartjs-2`)
- **Backend:** FastAPI (Python 3.10+), Pydantic v2, SQLAlchemy + SQLite
- **ML & Optimization:** scikit-learn, XGBoost, NumPy, Pandas, joblib

---

## Project Structure

```text
├── ARCHITECTURE.md           # Detailed system design & pipeline reference
├── backend/
│   ├── main.py               # FastAPI app, CORS, SQLite init
│   ├── models.py             # SQLAlchemy models (Vehicle, DeliveryOrder, OptimizationRun)
│   ├── schemas.py            # Pydantic request/response schemas
│   ├── requirements.txt      # Python dependencies
│   ├── routes/               # fleet.py, optimize.py
│   └── services/             # preprocessing, fuel_ml, cost_emissions, baseline, qpso, evaluator
├── ml/
│   ├── train.py              # Offline dataset prep, XGBoost training & model export
│   └── model.pkl             # Pre-trained fuel regression pipeline
└── frontend/                 # Vite + React + Tailwind dashboard
```

---

## Getting Started

### Prerequisites
- **Python 3.10+**
- **Node.js 18+** & **npm**

### 1. Backend Setup

From the project root:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
```

*(Optional — retrain `ml/model.pkl` from scratch:)*

```powershell
python ml\train.py
```

Start the FastAPI server:

```powershell
uvicorn backend.main:app --reload
```

- API runs at `http://127.0.0.1:8000`
- Interactive Swagger docs at `http://127.0.0.1:8000/docs`

### 2. Frontend Setup

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open **`http://localhost:5173`** in your browser.

---

## Quick Usage

1. Click **+ Sample Fleet** and **+ Sample Orders** (or add vehicles, search place names, and pin stops directly on the map).
2. Adjust speed, traffic factor, QPSO swarm/iterations, or objective weights if desired.
3. Click **Run QPSO Optimization** to watch animated truck navigation, inspect stop ETAs, compare Baseline vs. QPSO charts, view the stop-by-stop payload flow, and export results via **Export CSV**.

See [ARCHITECTURE.md](ARCHITECTURE.md) for full pipeline and endpoint details.
=======
# EcoRite
>>>>>>> 0611c870e58431c2263ca387c217df2a909d13bf
