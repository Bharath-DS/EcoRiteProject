from backend.schemas import ObjectiveWeights, PlanMetrics
from backend.services.cost_emissions import CostEmissionsCalculator
from backend.services.evaluator import evaluate_routes
from backend.services.fuel_ml import FuelPredictor
from backend.services.preprocessing import RoutingContext


def run_nearest_neighbor(
    context: RoutingContext,
    fuel_predictor: FuelPredictor,
    cost_calculator: CostEmissionsCalculator,
    weights: ObjectiveWeights,
) -> PlanMetrics:
    """Construct baseline vehicle routes via Nearest-Neighbor under capacity and deadline rules."""
    n_vehicles = len(context.vehicles)
    n_orders = len(context.orders)
    unvisited = set(range(n_orders))
    vehicle_sequences: list[list[int]] = [[] for _ in range(n_vehicles)]
    remaining_cap = [v.capacity_kg for v in context.vehicles]
    elapsed_min = [0.0 for _ in range(n_vehicles)]
    current_node = [0 for _ in range(n_vehicles)]

    # Greedy Nearest-Neighbor pass respecting capacity and preferring on-time stops.
    for v_idx in range(n_vehicles):
        while unvisited:
            candidates = [
                oi for oi in unvisited if context.orders[oi].cargo_load_kg <= remaining_cap[v_idx]
            ]
            if not candidates:
                break

            on_time = [
                oi
                for oi in candidates
                if elapsed_min[v_idx] + context.travel_time_matrix_min[current_node[v_idx], oi + 1]
                <= context.orders[oi].deadline_min
            ]
            pool = on_time if on_time else candidates
            best_oi = min(
                pool,
                key=lambda oi: context.distance_matrix_km[current_node[v_idx], oi + 1],
            )

            stop_node = best_oi + 1
            elapsed_min[v_idx] += float(context.travel_time_matrix_min[current_node[v_idx], stop_node])
            remaining_cap[v_idx] -= context.orders[best_oi].cargo_load_kg
            current_node[v_idx] = stop_node
            vehicle_sequences[v_idx].append(best_oi)
            unvisited.remove(best_oi)

    # Fallback: assign any remaining orders if demand exceeded total fleet capacity.
    for oi in sorted(unvisited):
        best_v = max(range(n_vehicles), key=lambda vi: remaining_cap[vi])
        vehicle_sequences[best_v].append(oi)
        remaining_cap[best_v] -= context.orders[oi].cargo_load_kg

    return evaluate_routes(
        vehicle_sequences=vehicle_sequences,
        context=context,
        fuel_predictor=fuel_predictor,
        cost_calculator=cost_calculator,
        weights=weights,
    )
