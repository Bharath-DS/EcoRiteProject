import csv
import io

from backend.schemas import (
    ComparisonSummary,
    ObjectiveWeights,
    PlanMetrics,
    RouteAssignment,
)
from backend.services.cost_emissions import CostEmissionsCalculator
from backend.services.fuel_ml import FuelPredictor
from backend.services.preprocessing import RoutingContext, build_segment_features

CAPACITY_PENALTY_PER_KG = 500.0
LATE_ORDER_PENALTY = 25.0
LATE_MINUTE_PENALTY = 0.5


def evaluate_routes(
    vehicle_sequences: list[list[int]],
    context: RoutingContext,
    fuel_predictor: FuelPredictor,
    cost_calculator: CostEmissionsCalculator,
    weights: ObjectiveWeights,
) -> PlanMetrics:
    """Simulate route sequences, batch-predict fuel via ML, and score multi-objective fitness."""
    segment_rows: list[dict[str, float | str]] = []
    segment_vehicle_idx: list[int] = []

    per_vehicle_dist = [0.0] * len(context.vehicles)
    per_vehicle_late = [0] * len(context.vehicles)
    total_delay_min = 0.0
    capacity_penalty = 0.0

    for v_idx, order_indices in enumerate(vehicle_sequences):
        vehicle = context.vehicles[v_idx]
        if not order_indices:
            continue

        remaining_load = sum(context.orders[oi].cargo_load_kg for oi in order_indices)
        if remaining_load > vehicle.capacity_kg:
            capacity_penalty += CAPACITY_PENALTY_PER_KG * (remaining_load - vehicle.capacity_kg)

        prev_node = 0
        elapsed_min = 0.0
        for oi in order_indices:
            node = oi + 1
            order = context.orders[oi]
            dist_km = float(context.distance_matrix_km[prev_node, node])
            elapsed_min += float(context.travel_time_matrix_min[prev_node, node])

            per_vehicle_dist[v_idx] += dist_km
            if elapsed_min > order.deadline_min:
                per_vehicle_late[v_idx] += 1
                total_delay_min += elapsed_min - order.deadline_min

            segment_rows.append(
                build_segment_features(
                    vehicle=vehicle,
                    distance_km=dist_km,
                    cargo_load_kg=remaining_load,
                    avg_speed_kmh=context.avg_speed_kmh,
                    traffic_factor=context.traffic_factor,
                )
            )
            segment_vehicle_idx.append(v_idx)

            remaining_load -= order.cargo_load_kg
            prev_node = node

        return_dist = float(context.distance_matrix_km[prev_node, 0])
        per_vehicle_dist[v_idx] += return_dist
        segment_rows.append(
            build_segment_features(
                vehicle=vehicle,
                distance_km=return_dist,
                cargo_load_kg=0.0,
                avg_speed_kmh=context.avg_speed_kmh,
                traffic_factor=context.traffic_factor,
            )
        )
        segment_vehicle_idx.append(v_idx)

    segment_fuels = fuel_predictor.predict_batch_fuel(segment_rows)
    per_vehicle_fuel = [0.0] * len(context.vehicles)
    for v_idx, fuel_l in zip(segment_vehicle_idx, segment_fuels):
        per_vehicle_fuel[v_idx] += fuel_l

    routes: list[RouteAssignment] = []
    total_distance = 0.0
    total_fuel = 0.0
    total_cost = 0.0
    total_co2 = 0.0
    total_late = 0

    for v_idx, order_indices in enumerate(vehicle_sequences):
        vehicle = context.vehicles[v_idx]
        fuel_l = per_vehicle_fuel[v_idx]
        ce = cost_calculator.calculate(fuel_l, vehicle.fuel_type)
        dist_km = per_vehicle_dist[v_idx]
        late = per_vehicle_late[v_idx]

        routes.append(
            RouteAssignment(
                vehicle_id=vehicle.id,
                vehicle_name=vehicle.name,
                order_sequence=[context.orders[oi].id for oi in order_indices],
                total_distance_km=round(dist_km, 3),
                total_fuel_liters=round(ce.fuel_liters, 3),
                fuel_cost=round(ce.fuel_cost, 2),
                co2_kg=round(ce.co2_kg, 3),
                late_orders=late,
            )
        )

        total_distance += dist_km
        total_fuel += ce.fuel_liters
        total_cost += ce.fuel_cost
        total_co2 += ce.co2_kg
        total_late += late

    late_cost = total_late * LATE_ORDER_PENALTY + total_delay_min * LATE_MINUTE_PENALTY
    fitness = (
        weights.fuel_cost * total_cost
        + weights.co2 * total_co2
        + weights.distance * total_distance
        + weights.late_penalty * late_cost
        + capacity_penalty
    )

    return PlanMetrics(
        routes=routes,
        total_distance_km=round(total_distance, 3),
        total_fuel_liters=round(total_fuel, 3),
        total_fuel_cost=round(total_cost, 2),
        total_co2_kg=round(total_co2, 3),
        total_late_orders=total_late,
        fitness_score=round(fitness, 4),
    )


def _pct_saved(base_val: float, opt_val: float) -> float:
    if base_val <= 1e-9:
        return 0.0
    return round(((base_val - opt_val) / base_val) * 100.0, 2)


def compare_plans(baseline: PlanMetrics, optimized: PlanMetrics) -> ComparisonSummary:
    """Compute percentage savings and deadline deltas between Baseline NN and QPSO plans."""
    return ComparisonSummary(
        distance_saved_pct=_pct_saved(baseline.total_distance_km, optimized.total_distance_km),
        fuel_saved_pct=_pct_saved(baseline.total_fuel_liters, optimized.total_fuel_liters),
        cost_saved_pct=_pct_saved(baseline.total_fuel_cost, optimized.total_fuel_cost),
        co2_saved_pct=_pct_saved(baseline.total_co2_kg, optimized.total_co2_kg),
        late_orders_delta=baseline.total_late_orders - optimized.total_late_orders,
    )


def export_comparison_csv(baseline: PlanMetrics, optimized: PlanMetrics) -> str:
    """Format Baseline vs. QPSO route assignments and KPIs into CSV text for download."""
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        ["Method", "Vehicle", "Order Sequence", "Distance (km)", "Fuel (L)", "Fuel Cost", "CO2 (kg)", "Late Orders"]
    )
    for label, plan in [("Baseline NN", baseline), ("QPSO", optimized)]:
        for route in plan.routes:
            writer.writerow(
                [
                    label,
                    route.vehicle_name,
                    "->".join(str(oid) for oid in route.order_sequence) or "Idle",
                    route.total_distance_km,
                    route.total_fuel_liters,
                    route.fuel_cost,
                    route.co2_kg,
                    route.late_orders,
                ]
            )
    return buf.getvalue()
