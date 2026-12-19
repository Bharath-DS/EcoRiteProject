from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.models import init_db
from backend.routes import fleet, optimize

app = FastAPI(
    title="Q-Fleet AI",
    description="Quantum-Inspired Multi-Objective Optimization for ML-Based Delivery Fleet Routing",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    """Initialize SQLite tables on application startup."""
    init_db()


@app.get("/health")
def health_check() -> dict[str, str]:
    """Return basic service health status."""
    return {"status": "ok"}


app.include_router(fleet.router, prefix="/api/fleet", tags=["Fleet"])
app.include_router(optimize.router, prefix="/api/optimize", tags=["Optimize"])
