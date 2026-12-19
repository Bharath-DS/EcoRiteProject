import math
from dataclasses import dataclass
from typing import Sequence

import numpy as np

from backend.models import DeliveryOrder, Vehicle
from backend.schemas import DepotLocation

EARTH_RADIUS_KM = 6371.0


@dataclass
class RoutingContext:
    """Precomputed matrices and metadata shared across Baseline NN and QPSO."""

    depot: DepotLocation
    vehicles: list[Vehicle]
    orders: list[DeliveryOrder]
    distance_matrix_km: np.ndarray
    travel_time_matrix_min: np.ndarray
    avg_speed_kmh: float
    traffic_factor: float


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Compute great-circle distance in kilometers between two GPS coordinates."""
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lam = math.radians(lon2 - lon1)
    a = math.sin(d_phi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lam / 2.0) ** 2
    return 2.0 * EARTH_RADIUS_KM * math.asin(min(1.0, math.sqrt(a)))


def build_distance_matrix(
    depot: DepotLocation,
    orders: Sequence[DeliveryOrder],
) -> np.ndarray:
    """Build an (N+1)x(N+1) pairwise distance matrix with index 0 as the depot."""
    coords = [(depot.latitude, depot.longitude)] + [
        (order.latitude, order.longitude) for order in orders
    ]
    size = len(coords)
    matrix = np.zeros((size, size), dtype=float)
    for i in range(size):
        for j in range(i + 1, size):
            dist = haversine_km(coords[i][0], coords[i][1], coords[j][0], coords[j][1])
            matrix[i, j] = dist
            matrix[j, i] = dist
    return matrix


def build_segment_features(
    vehicle: Vehicle,
    distance_km: float,
    cargo_load_kg: float,
    avg_speed_kmh: float,
    traffic_factor: float,
) -> dict[str, float | str]:
    """Build a single vehicle-route feature dictionary for ML fuel prediction."""
    return {
        "distance_km": float(distance_km),
        "cargo_load_kg": float(cargo_load_kg),
        "curb_weight_kg": float(vehicle.curb_weight_kg),
        "avg_speed_kmh": float(avg_speed_kmh),
        "traffic_factor": float(traffic_factor),
        "vehicle_type": vehicle.vehicle_type,
        "fuel_type": vehicle.fuel_type,
    }


def prepare_routing_context(
    depot: DepotLocation,
    vehicles: Sequence[Vehicle],
    orders: Sequence[DeliveryOrder],
    avg_speed_kmh: float,
    traffic_factor: float,
) -> RoutingContext:
    """Precompute distance/time matrices and package vehicles and orders for routing."""
    distance_matrix = build_distance_matrix(depot, orders)
    effective_speed_kmh = max(avg_speed_kmh / max(traffic_factor, 0.5), 5.0)
    travel_time_matrix = (distance_matrix / effective_speed_kmh) * 60.0
    return RoutingContext(
        depot=depot,
        vehicles=list(vehicles),
        orders=list(orders),
        distance_matrix_km=distance_matrix,
        travel_time_matrix_min=travel_time_matrix,
        avg_speed_kmh=avg_speed_kmh,
        traffic_factor=traffic_factor,
    )
