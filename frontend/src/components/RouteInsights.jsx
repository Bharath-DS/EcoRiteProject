import { useMemo } from "react";
import {
  ROUTE_COLORS,
  buildRouteTimeline,
  getEffectiveSpeedKmh,
} from "../utils/routeGeo.js";

export default function RouteInsights({
  depot,
  orders,
  vehicles,
  avgSpeed,
  trafficFactor,
  result,
}) {
  const orderMap = useMemo(() => new Map(orders.map((o) => [o.id, o])), [orders]);
  const vehicleMap = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles]);
  const effectiveSpeedKmh = getEffectiveSpeedKmh(avgSpeed, trafficFactor);

  const qpsoTimelines = useMemo(() => {
    if (!result?.qpso?.routes) return [];
    return result.qpso.routes.map((route, idx) =>
      buildRouteTimeline(
        depot,
        route,
        orderMap,
        vehicleMap,
        effectiveSpeedKmh,
        ROUTE_COLORS[idx % ROUTE_COLORS.length]
      )
    );
  }, [result, depot, orderMap, vehicleMap, effectiveSpeedKmh]);

  if (!result) return null;

  return (
    <section className="space-y-4 rounded-2xl border border-indigo-950/80 bg-[#0b1224]/90 p-5 shadow-2xl backdrop-blur">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-950/80 pb-3">
        <div>
          <h2 className="text-lg font-semibold text-white">
            How Each QPSO Route Moves (Stop-by-Stop Payload & ETA Flow)
          </h2>
          <p className="text-xs text-slate-400">
            Step-by-step vehicle movement sequence, dynamic cargo unloading, and Baseline NN comparison
          </p>
        </div>
        <span className="rounded-full border border-emerald-700/60 bg-emerald-950/50 px-3 py-1 text-xs font-medium text-emerald-300">
          Fitness: {result.qpso.fitness_score} vs Baseline {result.baseline.fitness_score}
        </span>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        {qpsoTimelines.map((tl) => {
          const baselineRoute = result.baseline.routes.find((r) => r.vehicle_id === tl.vehicleId);
          const initialLoad = tl.segments[0]?.loadKg ?? 0;

          return (
            <div
              key={`insight-${tl.vehicleId}`}
              className="flex flex-col justify-between rounded-xl border border-indigo-950/90 bg-[#060913]/85 p-4"
            >
              <div>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-block h-3 w-3 rounded-full"
                      style={{ backgroundColor: tl.color }}
                    />
                    <span className="font-semibold text-white">{tl.vehicleName}</span>
                  </div>
                  <span className="rounded bg-indigo-950/80 px-2 py-0.5 text-[10px] capitalize text-indigo-200">
                    {tl.vehicleType.replace("_", " ")} • {tl.fuelType}
                  </span>
                </div>

                {tl.route.order_sequence.length === 0 ? (
                  <p className="rounded-lg border border-slate-800 bg-slate-900/50 p-3 text-xs text-slate-400">
                    Remained idle at depot (all orders efficiently covered by other vehicles).
                  </p>
                ) : (
                  <ol className="relative ml-2 space-y-2.5 border-l border-indigo-900/80 pl-4 text-xs">
                    <li>
                      <span className="absolute -left-[5px] mt-1 h-2.5 w-2.5 rounded-full bg-amber-400" />
                      <p className="font-medium text-amber-300">
                        Depart {depot.name || "Depot"}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Carrying {initialLoad} kg / {tl.capacityKg} kg max cap
                      </p>
                    </li>

                    {tl.segments.map((seg, sIdx) => {
                      const isReturn = !seg.to.orderId;
                      const order = isReturn ? null : orderMap.get(seg.to.orderId);
                      const isLate =
                        !isReturn && order && seg.endMin > Number(order.deadline_min);

                      return (
                        <li key={sIdx}>
                          <span
                            className={`absolute -left-[5px] mt-1 h-2.5 w-2.5 rounded-full ${
                              isReturn
                                ? "bg-amber-400"
                                : isLate
                                ? "bg-rose-400"
                                : "bg-emerald-400"
                            }`}
                          />
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-white">
                              {isReturn ? `Return to ${depot.name || "Depot"}` : seg.to.label}
                            </span>
                            <span className="font-mono text-[10px] text-cyan-300">
                              {seg.endMin.toFixed(1)} min
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400">
                            Leg {seg.distKm.toFixed(2)} km •{" "}
                            {isReturn
                              ? "Empty return (0 kg)"
                              : `Unload ${order?.cargo_load_kg} kg (deadline ${order?.deadline_min}m)`}
                          </p>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-indigo-950/80 pt-2.5 text-[11px] text-slate-400">
                <span>
                  QPSO: <strong className="text-emerald-300">{tl.route.total_distance_km} km</strong> •{" "}
                  {tl.route.total_fuel_liters} L
                </span>
                <span>
                  Baseline:{" "}
                  {baselineRoute && baselineRoute.order_sequence.length > 0
                    ? `${baselineRoute.total_distance_km} km (${baselineRoute.late_orders} late)`
                    : "Idle"}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
