import numpy as np

from backend.schemas import ObjectiveWeights, PlanMetrics
from backend.services.cost_emissions import CostEmissionsCalculator
from backend.services.evaluator import evaluate_routes
from backend.services.fuel_ml import FuelPredictor
from backend.services.preprocessing import RoutingContext


def _decode_particle(position: np.ndarray, context: RoutingContext) -> list[list[int]]:
    """Decode a 2N continuous vector in [0, 1] into capacity-aware vehicle route sequences."""
    n_orders = len(context.orders)
    n_vehicles = len(context.vehicles)
    veh_keys = position[:n_orders]
    seq_keys = position[n_orders:]

    # Process orders in priority order while repairing capacity overflows when possible.
    order_priority = np.argsort(seq_keys)
    remaining_cap = [v.capacity_kg for v in context.vehicles]
    vehicle_sequences: list[list[int]] = [[] for _ in range(n_vehicles)]

    for oi in order_priority:
        order_idx = int(oi)
        load = context.orders[order_idx].cargo_load_kg
        preferred_v = min(int(veh_keys[order_idx] * n_vehicles), n_vehicles - 1)

        # Build candidate vehicle preference ordered by circular distance from preferred_v.
        ranked_vehicles = sorted(
            range(n_vehicles),
            key=lambda vi: abs((vi / max(n_vehicles - 1, 1)) - veh_keys[order_idx]),
        )
        if preferred_v in ranked_vehicles:
            ranked_vehicles.remove(preferred_v)
            ranked_vehicles.insert(0, preferred_v)

        assigned = False
        for vi in ranked_vehicles:
            if remaining_cap[vi] >= load:
                vehicle_sequences[vi].append(order_idx)
                remaining_cap[vi] -= load
                assigned = True
                break

        if not assigned:
            best_vi = max(range(n_vehicles), key=lambda vi: remaining_cap[vi])
            vehicle_sequences[best_vi].append(order_idx)
            remaining_cap[best_vi] -= load

    return vehicle_sequences


def evaluate_particle_fitness(
    position: list[float] | np.ndarray,
    context: RoutingContext,
    fuel_predictor: FuelPredictor,
    cost_calculator: CostEmissionsCalculator,
    weights: ObjectiveWeights,
) -> tuple[float, PlanMetrics]:
    """Decode a continuous particle vector into feasible routes and compute multi-objective fitness."""
    vec = np.asarray(position, dtype=float)
    sequences = _decode_particle(vec, context)
    plan = evaluate_routes(
        vehicle_sequences=sequences,
        context=context,
        fuel_predictor=fuel_predictor,
        cost_calculator=cost_calculator,
        weights=weights,
    )
    return plan.fitness_score, plan


def _extract_pareto_front(candidates: list[dict[str, float]]) -> list[dict[str, float]]:
    """Filter evaluated solutions to non-dominated points across cost, CO2, distance, and delays."""
    unique: list[dict[str, float]] = []
    seen: set[tuple[float, float, float, int]] = set()
    for c in candidates:
        sig = (
            c["total_fuel_cost"],
            c["total_co2_kg"],
            c["total_distance_km"],
            int(c["total_late_orders"]),
        )
        if sig not in seen:
            seen.add(sig)
            unique.append(c)

    pareto: list[dict[str, float]] = []
    for i, p in enumerate(unique):
        dominated = False
        for j, q in enumerate(unique):
            if i == j:
                continue
            no_worse = (
                q["total_fuel_cost"] <= p["total_fuel_cost"]
                and q["total_co2_kg"] <= p["total_co2_kg"]
                and q["total_distance_km"] <= p["total_distance_km"]
                and q["total_late_orders"] <= p["total_late_orders"]
            )
            strictly_better = (
                q["total_fuel_cost"] < p["total_fuel_cost"]
                or q["total_co2_kg"] < p["total_co2_kg"]
                or q["total_distance_km"] < p["total_distance_km"]
                or q["total_late_orders"] < p["total_late_orders"]
            )
            if no_worse and strictly_better:
                dominated = True
                break
        if not dominated:
            pareto.append(p)

    pareto.sort(key=lambda item: item["fitness_score"])
    return pareto[:30]


def run_qpso_optimization(
    context: RoutingContext,
    fuel_predictor: FuelPredictor,
    cost_calculator: CostEmissionsCalculator,
    weights: ObjectiveWeights,
    swarm_size: int = 30,
    max_iter: int = 60,
    seed: int = 42,
) -> tuple[PlanMetrics, list[dict[str, float]]]:
    """Run classical QPSO to minimize fuel cost, CO2, distance, and late penalties.

    Returns the best feasible plan along with non-dominated Pareto front points.
    """
    rng = np.random.default_rng(seed)
    dim = 2 * len(context.orders)

    positions = rng.uniform(0.0, 1.0, size=(swarm_size, dim))
    pbest_pos = positions.copy()
    pbest_fit = np.full(swarm_size, np.inf)

    gbest_pos = positions[0].copy()
    gbest_fit = np.inf
    gbest_plan: PlanMetrics | None = None
    history: list[dict[str, float]] = []

    for it in range(max_iter):
        for i in range(swarm_size):
            fit, plan = evaluate_particle_fitness(
                positions[i], context, fuel_predictor, cost_calculator, weights
            )
            history.append(
                {
                    "total_fuel_cost": plan.total_fuel_cost,
                    "total_co2_kg": plan.total_co2_kg,
                    "total_distance_km": plan.total_distance_km,
                    "total_late_orders": float(plan.total_late_orders),
                    "fitness_score": plan.fitness_score,
                }
            )
            if fit < pbest_fit[i]:
                pbest_fit[i] = fit
                pbest_pos[i] = positions[i].copy()
            if fit < gbest_fit:
                gbest_fit = fit
                gbest_pos = positions[i].copy()
                gbest_plan = plan

        # Classical QPSO delta potential well position update.
        beta = 1.0 - 0.5 * (it / max(max_iter - 1, 1))
        mbest = np.mean(pbest_pos, axis=0)

        phi = rng.uniform(0.0, 1.0, size=(swarm_size, dim))
        attractor = phi * pbest_pos + (1.0 - phi) * gbest_pos
        u = np.clip(rng.uniform(0.0, 1.0, size=(swarm_size, dim)), 1e-9, 1.0)
        sign = np.where(rng.uniform(0.0, 1.0, size=(swarm_size, dim)) < 0.5, 1.0, -1.0)

        positions = attractor + sign * beta * np.abs(mbest - positions) * np.log(1.0 / u)
        positions = np.clip(positions, 0.0, 1.0)

    assert gbest_plan is not None
    pareto_front = _extract_pareto_front(history)
    return gbest_plan, pareto_front
