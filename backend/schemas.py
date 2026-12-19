from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class VehicleCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    vehicle_type: Literal["van", "light_truck", "heavy_truck"]
    curb_weight_kg: float = Field(..., gt=0)
    capacity_kg: float = Field(..., gt=0)
    fuel_type: Literal["diesel", "petrol"]


class VehicleRead(VehicleCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: datetime


class DeliveryOrderCreate(BaseModel):
    customer_name: str = Field(..., min_length=1, max_length=100)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    cargo_load_kg: float = Field(..., gt=0)
    deadline_min: int = Field(..., gt=0)


class DeliveryOrderRead(DeliveryOrderCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: datetime


class DepotLocation(BaseModel):
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)


class ObjectiveWeights(BaseModel):
    fuel_cost: float = Field(0.35, ge=0.0)
    co2: float = Field(0.30, ge=0.0)
    distance: float = Field(0.20, ge=0.0)
    late_penalty: float = Field(0.15, ge=0.0)


class OptimizeRequest(BaseModel):
    depot: DepotLocation
    vehicle_ids: list[int] = Field(..., min_length=1)
    order_ids: list[int] = Field(..., min_length=1)
    avg_speed_kmh: float = Field(40.0, gt=0)
    traffic_factor: float = Field(1.0, ge=0.5, le=3.0)
    weights: ObjectiveWeights = Field(default_factory=ObjectiveWeights)
    swarm_size: int = Field(30, ge=5, le=200)
    max_iter: int = Field(60, ge=10, le=500)


class RouteAssignment(BaseModel):
    vehicle_id: int
    vehicle_name: str
    order_sequence: list[int]
    total_distance_km: float
    total_fuel_liters: float
    fuel_cost: float
    co2_kg: float
    late_orders: int


class PlanMetrics(BaseModel):
    routes: list[RouteAssignment]
    total_distance_km: float
    total_fuel_liters: float
    total_fuel_cost: float
    total_co2_kg: float
    total_late_orders: int
    fitness_score: float


class ComparisonSummary(BaseModel):
    distance_saved_pct: float
    fuel_saved_pct: float
    cost_saved_pct: float
    co2_saved_pct: float
    late_orders_delta: int


class OptimizationResponse(BaseModel):
    run_id: int
    baseline: PlanMetrics
    qpso: PlanMetrics
    pareto_front: list[dict[str, float]]
    comparison: ComparisonSummary
    created_at: datetime
