from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import PlainTextResponse
from sqlalchemy.orm import Session

from backend.models import DeliveryOrder, OptimizationRun, Vehicle, get_db
from backend.schemas import OptimizationResponse, OptimizeRequest, PlanMetrics
from backend.services import (
    baseline,
    cost_emissions,
    evaluator,
    fuel_ml,
    preprocessing,
    qpso,
)

router = APIRouter()


@router.post("/run", response_model=OptimizationResponse)
def run_optimization(payload: OptimizeRequest, db: Session = Depends(get_db)) -> OptimizationResponse:
    """Execute end-to-end preprocessing, ML fuel inference, Baseline NN, QPSO, and evaluation."""
    vehicles = db.query(Vehicle).filter(Vehicle.id.in_(payload.vehicle_ids)).all()
    orders = db.query(DeliveryOrder).filter(DeliveryOrder.id.in_(payload.order_ids)).all()

    if len(vehicles) != len(set(payload.vehicle_ids)):
        raise HTTPException(status_code=404, detail="One or more vehicle IDs not found")
    if len(orders) != len(set(payload.order_ids)):
        raise HTTPException(status_code=404, detail="One or more order IDs not found")

    context = preprocessing.prepare_routing_context(
        depot=payload.depot,
        vehicles=vehicles,
        orders=orders,
        avg_speed_kmh=payload.avg_speed_kmh,
        traffic_factor=payload.traffic_factor,
    )
    fuel_estimator = fuel_ml.FuelPredictor()
    cost_calculator = cost_emissions.CostEmissionsCalculator()

    baseline_plan = baseline.run_nearest_neighbor(
        context=context,
        fuel_predictor=fuel_estimator,
        cost_calculator=cost_calculator,
        weights=payload.weights,
    )
    qpso_plan, pareto_front = qpso.run_qpso_optimization(
        context=context,
        fuel_predictor=fuel_estimator,
        cost_calculator=cost_calculator,
        weights=payload.weights,
        swarm_size=payload.swarm_size,
        max_iter=payload.max_iter,
    )
    comparison = evaluator.compare_plans(baseline=baseline_plan, optimized=qpso_plan)

    run_record = OptimizationRun(
        depot_lat=payload.depot.latitude,
        depot_lng=payload.depot.longitude,
        baseline_metrics=baseline_plan.model_dump(),
        qpso_metrics=qpso_plan.model_dump(),
        comparison_summary=comparison.model_dump(),
    )
    db.add(run_record)
    db.commit()
    db.refresh(run_record)

    return OptimizationResponse(
        run_id=run_record.id,
        baseline=baseline_plan,
        qpso=qpso_plan,
        pareto_front=pareto_front,
        comparison=comparison,
        created_at=run_record.created_at,
    )


@router.get("/runs")
def list_runs(db: Session = Depends(get_db)) -> list[dict]:
    """List past optimization runs ordered newest first."""
    runs = db.query(OptimizationRun).order_by(OptimizationRun.id.desc()).all()
    return [
        {
            "run_id": r.id,
            "comparison": r.comparison_summary,
            "created_at": r.created_at,
        }
        for r in runs
    ]


@router.get("/runs/{run_id}")
def get_run(run_id: int, db: Session = Depends(get_db)) -> dict:
    """Return full details of a stored optimization run."""
    run = db.get(OptimizationRun, run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Optimization run not found")
    return {
        "run_id": run.id,
        "depot": {"latitude": run.depot_lat, "longitude": run.depot_lng},
        "baseline": run.baseline_metrics,
        "qpso": run.qpso_metrics,
        "comparison": run.comparison_summary,
        "created_at": run.created_at,
    }


@router.get("/runs/{run_id}/csv", response_class=PlainTextResponse)
def export_run_csv(run_id: int, db: Session = Depends(get_db)) -> PlainTextResponse:
    """Download Baseline vs. QPSO route comparison as a CSV file."""
    run = db.get(OptimizationRun, run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Optimization run not found")
    csv_text = evaluator.export_comparison_csv(
        baseline=PlanMetrics(**run.baseline_metrics),
        optimized=PlanMetrics(**run.qpso_metrics),
    )
    return PlainTextResponse(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="q_fleet_run_{run_id}.csv"'},
    )
