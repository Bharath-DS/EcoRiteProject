import { useEffect, useMemo, useState } from "react";
import { api } from "./api/client.js";
import ComparisonCharts from "./components/ComparisonCharts.jsx";
import FleetForm from "./components/FleetForm.jsx";
import OrderForm from "./components/OrderForm.jsx";
import RouteInsights from "./components/RouteInsights.jsx";
import RouteMap from "./components/RouteMap.jsx";
import { reverseGeocode, searchPlaces } from "./utils/geocode.js";

export default function App() {
  const [vehicles, setVehicles] = useState([]);
  const [orders, setOrders] = useState([]);
  const [selectedVehicleIds, setSelectedVehicleIds] = useState([]);
  const [selectedOrderIds, setSelectedOrderIds] = useState([]);

  const [depot, setDepot] = useState({
    name: "Bengaluru Central Depot",
    latitude: 12.9716,
    longitude: 77.5946,
  });
  const [depotQuery, setDepotQuery] = useState("");
  const [depotSuggestions, setDepotSuggestions] = useState([]);
  const [searchingDepot, setSearchingDepot] = useState(false);

  const [pickMode, setPickMode] = useState("view");
  const [draftOrderPin, setDraftOrderPin] = useState(null);

  const [avgSpeed, setAvgSpeed] = useState(40);
  const [trafficFactor, setTrafficFactor] = useState(1.2);
  const [swarmSize, setSwarmSize] = useState(30);
  const [maxIter, setMaxIter] = useState(60);
  const [showWeights, setShowWeights] = useState(false);
  const [weights, setWeights] = useState({
    fuel_cost: 0.35,
    co2: 0.30,
    distance: 0.20,
    late_penalty: 0.15,
  });

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [apiOnline, setApiOnline] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadInitial = async () => {
      try {
        const [vList, oList] = await Promise.all([api.getVehicles(), api.getOrders()]);
        setVehicles(vList);
        setOrders(oList);
        setSelectedVehicleIds(vList.map((v) => v.id));
        setSelectedOrderIds(oList.map((o) => o.id));
        setApiOnline(true);
      } catch (err) {
        setApiOnline(false);
        setError(`Backend connection failed: ${err.message}`);
      }
    };
    loadInitial();
  }, []);

  const toggleId = (id, list, setter) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const toggleAll = (items, selected, setter) => {
    setter(selected.length === items.length ? [] : items.map((item) => item.id));
  };

  const handleSearchDepot = async () => {
    if (!depotQuery.trim()) return;
    setSearchingDepot(true);
    setError("");
    try {
      const places = await searchPlaces(depotQuery);
      if (places.length === 0) {
        setError("No matching depot location found. Try 'Pin Depot' on the map.");
      }
      setDepotSuggestions(places);
    } catch {
      setError("Place search unavailable right now. Click 'Pin Depot' on the map instead.");
    } finally {
      setSearchingDepot(false);
    }
  };

  const handleMapPick = async (mode, lat, lng) => {
    const placeName = await reverseGeocode(lat, lng);
    if (mode === "depot") {
      setDepot({
        name: placeName || `Pinned Depot (${lat.toFixed(3)}, ${lng.toFixed(3)})`,
        latitude: lat,
        longitude: lng,
      });
      setPickMode("view");
      return;
    }
    if (mode === "order") {
      setDraftOrderPin({
        latitude: lat,
        longitude: lng,
        label: placeName || `Pinned Stop (${lat.toFixed(3)}, ${lng.toFixed(3)})`,
      });
      setPickMode("view");
    }
  };

  const handleAddVehicle = async (payload) => {
    setError("");
    const created = await api.createVehicle(payload);
    setVehicles((prev) => [...prev, created]);
    setSelectedVehicleIds((prev) => [...prev, created.id]);
  };

  const handleDeleteVehicle = async (id) => {
    setError("");
    await api.deleteVehicle(id);
    setVehicles((prev) => prev.filter((v) => v.id !== id));
    setSelectedVehicleIds((prev) => prev.filter((x) => x !== id));
  };

  const handleAddOrder = async (payload) => {
    setError("");
    const created = await api.createOrder(payload);
    setOrders((prev) => [...prev, created]);
    setSelectedOrderIds((prev) => [...prev, created.id]);
  };

  const handleDeleteOrder = async (id) => {
    setError("");
    await api.deleteOrder(id);
    setOrders((prev) => prev.filter((o) => o.id !== id));
    setSelectedOrderIds((prev) => prev.filter((x) => x !== id));
  };

  const handleOptimize = async () => {
    if (selectedVehicleIds.length === 0 || selectedOrderIds.length === 0) {
      setError("Select at least one vehicle and one delivery order.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const response = await api.runOptimization({
        depot: {
          latitude: Number(depot.latitude),
          longitude: Number(depot.longitude),
        },
        vehicle_ids: selectedVehicleIds,
        order_ids: selectedOrderIds,
        avg_speed_kmh: Number(avgSpeed),
        traffic_factor: Number(trafficFactor),
        weights: {
          fuel_cost: Number(weights.fuel_cost),
          co2: Number(weights.co2),
          distance: Number(weights.distance),
          late_penalty: Number(weights.late_penalty),
        },
        swarm_size: Number(swarmSize),
        max_iter: Number(maxIter),
      });
      setResult(response);
      setApiOnline(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const selectedVehicles = useMemo(
    () => vehicles.filter((v) => selectedVehicleIds.includes(v.id)),
    [vehicles, selectedVehicleIds]
  );
  const selectedOrders = useMemo(
    () => orders.filter((o) => selectedOrderIds.includes(o.id)),
    [orders, selectedOrderIds]
  );

  const totalCapKg = selectedVehicles.reduce((sum, v) => sum + Number(v.capacity_kg), 0);
  const totalLoadKg = selectedOrders.reduce((sum, o) => sum + Number(o.cargo_load_kg), 0);
  const utilPct = totalCapKg > 0 ? Math.round((totalLoadKg / totalCapKg) * 100) : 0;

  const kpis = result
    ? [
        {
          label: "Fuel Saved",
          value: `${result.comparison.fuel_saved_pct}%`,
          sub: `${result.qpso.total_fuel_liters} L vs ${result.baseline.total_fuel_liters} L`,
          accent: "from-emerald-500/20 to-emerald-950/10 border-t-emerald-400",
        },
        {
          label: "Cost Saved",
          value: `${result.comparison.cost_saved_pct}%`,
          sub: `$${result.qpso.total_fuel_cost} vs $${result.baseline.total_fuel_cost}`,
          accent: "from-teal-500/20 to-teal-950/10 border-t-teal-400",
        },
        {
          label: "CO₂ Reduced",
          value: `${result.comparison.co2_saved_pct}%`,
          sub: `${result.qpso.total_co2_kg} kg vs ${result.baseline.total_co2_kg} kg`,
          accent: "from-cyan-500/20 to-cyan-950/10 border-t-cyan-400",
        },
        {
          label: "Distance Saved",
          value: `${result.comparison.distance_saved_pct}%`,
          sub: `${result.qpso.total_distance_km} km vs ${result.baseline.total_distance_km} km`,
          accent: "from-violet-500/20 to-violet-950/10 border-t-violet-400",
        },
        {
          label: "Late Orders",
          value: `${result.qpso.total_late_orders}`,
          sub: `Delta vs Baseline: ${result.comparison.late_orders_delta >= 0 ? "-" : "+"}${Math.abs(result.comparison.late_orders_delta)}`,
          accent:
            result.qpso.total_late_orders > 0
              ? "from-amber-500/20 to-amber-950/10 border-t-amber-400"
              : "from-emerald-500/20 to-emerald-950/10 border-t-emerald-400",
        },
      ]
    : [];

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-5 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-indigo-950/80 pb-4">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-500/40 bg-gradient-to-br from-emerald-500/25 via-cyan-500/20 to-violet-500/25 text-cyan-300 shadow-lg">
            <svg viewBox="0 0 24 24" className="h-6 w-6 fill-none stroke-current" strokeWidth="1.8">
              <path d="M3 7h11v8H3zM14 10h4l3 3v2h-7v-5z" strokeLinejoin="round" />
              <circle cx="7.5" cy="17.5" r="1.8" />
              <circle cx="17.5" cy="17.5" r="1.8" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="bg-gradient-to-r from-white via-cyan-100 to-emerald-200 bg-clip-text text-2xl font-bold tracking-tight text-transparent">
                Q-Fleet AI
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                  apiOnline
                    ? "border-emerald-600/50 bg-emerald-950/60 text-emerald-300"
                    : "border-rose-700/60 bg-rose-950/60 text-rose-300"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${apiOnline ? "bg-emerald-400" : "bg-rose-400"}`}
                />
                {apiOnline ? "API Online" : "Offline"}
              </span>
            </div>
            <p className="text-xs text-slate-400 sm:text-sm">
              Quantum-Inspired Multi-Objective Optimization for ML-Based Fuel-Efficient Delivery Fleet Routing
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleOptimize}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-950/60 transition hover:brightness-110 disabled:opacity-50"
        >
          {loading && (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-950/30 border-t-slate-950" />
          )}
          {loading ? "Optimizing Routes..." : "Run QPSO Optimization"}
        </button>
      </header>

      {error && (
        <div className="rounded-xl border border-rose-700/70 bg-rose-950/60 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Depot Location & Simulation Parameters */}
      <section className="space-y-3 rounded-2xl border border-indigo-950/80 bg-[#0b1224]/90 p-4 shadow-xl backdrop-blur">
        <div className="grid gap-3 lg:grid-cols-12">
          {/* Depot Place Search & Pin */}
          <div className="relative space-y-1.5 lg:col-span-5">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-300">
              <span>Dispatch Depot Location</span>
              <span className="font-mono text-[10px] text-amber-300">
                {depot.name} ({Number(depot.latitude).toFixed(3)}, {Number(depot.longitude).toFixed(3)})
              </span>
            </div>
            <div className="flex gap-1.5">
              <input
                type="text"
                placeholder="Search depot city or landmark (e.g. MG Road, Bengaluru)"
                value={depotQuery}
                onChange={(e) => setDepotQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleSearchDepot();
                  }
                }}
                className="w-full rounded-lg border border-indigo-900/80 bg-[#060913] px-3 py-1.5 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
              />
              <button
                type="button"
                disabled={searchingDepot}
                onClick={handleSearchDepot}
                className="shrink-0 rounded-lg border border-amber-700/60 bg-amber-950/50 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-900/60"
              >
                {searchingDepot ? "..." : "Find"}
              </button>
              <button
                type="button"
                onClick={() => setPickMode(pickMode === "depot" ? "view" : "depot")}
                className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  pickMode === "depot"
                    ? "border-amber-300 bg-amber-500 text-slate-950"
                    : "border-amber-700/60 bg-amber-950/50 text-amber-300 hover:bg-amber-900/60"
                }`}
              >
                {pickMode === "depot" ? "Click Map..." : "Pin Depot"}
              </button>
            </div>

            {depotSuggestions.length > 0 && (
              <div className="absolute z-[1200] mt-1 max-h-40 w-full overflow-y-auto rounded-lg border border-amber-700/60 bg-[#060913] text-xs shadow-2xl">
                {depotSuggestions.map((place, idx) => (
                  <button
                    key={`${place.latitude}-${place.longitude}-${idx}`}
                    type="button"
                    onClick={() => {
                      setDepot({
                        name: place.shortName,
                        latitude: place.latitude,
                        longitude: place.longitude,
                      });
                      setDepotQuery(place.label);
                      setDepotSuggestions([]);
                    }}
                    className="block w-full border-b border-indigo-950/70 px-3 py-2 text-left text-slate-200 last:border-none hover:bg-amber-950/40"
                  >
                    <span className="font-semibold text-amber-300">{place.shortName}</span>
                    <span className="ml-1.5 text-[11px] text-slate-400">{place.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-7">
            <label className="text-[11px] font-medium text-slate-300">
              Avg Speed (km/h)
              <input
                type="number"
                min="10"
                max="100"
                placeholder="e.g. 40"
                value={avgSpeed}
                onChange={(e) => setAvgSpeed(e.target.value)}
                className="mt-1 w-full rounded-lg border border-indigo-900/80 bg-[#060913] px-2.5 py-1.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
              />
            </label>
            <label className="text-[11px] font-medium text-slate-300">
              Traffic Factor (1.0 = Clear)
              <input
                type="number"
                min="0.5"
                max="3.0"
                step="0.1"
                placeholder="e.g. 1.2"
                value={trafficFactor}
                onChange={(e) => setTrafficFactor(e.target.value)}
                className="mt-1 w-full rounded-lg border border-indigo-900/80 bg-[#060913] px-2.5 py-1.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
              />
            </label>
            <label className="text-[11px] font-medium text-slate-300">
              QPSO Swarm Size
              <input
                type="number"
                min="5"
                max="200"
                placeholder="e.g. 30"
                value={swarmSize}
                onChange={(e) => setSwarmSize(e.target.value)}
                className="mt-1 w-full rounded-lg border border-indigo-900/80 bg-[#060913] px-2.5 py-1.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
              />
            </label>
            <label className="text-[11px] font-medium text-slate-300">
              QPSO Iterations
              <input
                type="number"
                min="10"
                max="500"
                placeholder="e.g. 60"
                value={maxIter}
                onChange={(e) => setMaxIter(e.target.value)}
                className="mt-1 w-full rounded-lg border border-indigo-900/80 bg-[#060913] px-2.5 py-1.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
              />
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-indigo-950/80 pt-3 text-xs">
          <div className="flex flex-1 items-center gap-3">
            <span className="text-slate-400">Fleet Capacity Load:</span>
            <div className="h-2 w-36 overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full transition-all ${
                  utilPct > 100 ? "bg-rose-500" : utilPct > 85 ? "bg-amber-400" : "bg-gradient-to-r from-emerald-400 to-cyan-400"
                }`}
                style={{ width: `${Math.min(100, utilPct)}%` }}
              />
            </div>
            <span className={utilPct > 100 ? "font-semibold text-rose-400" : "text-slate-300"}>
              {totalLoadKg} / {totalCapKg} kg ({utilPct}%)
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowWeights((s) => !s)}
            className="rounded-lg border border-indigo-900/80 bg-[#060913] px-3 py-1 text-slate-300 hover:text-white"
          >
            {showWeights ? "Hide Objective Weights" : "Tune Objective Weights"}
          </button>
        </div>

        {showWeights && (
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-indigo-950/80 bg-[#060913]/80 p-3 sm:grid-cols-4">
            {[
              { key: "fuel_cost", label: "Fuel Cost Weight" },
              { key: "co2", label: "CO₂ Weight" },
              { key: "distance", label: "Distance Weight" },
              { key: "late_penalty", label: "Late Penalty Weight" },
            ].map((item) => (
              <label key={item.key} className="text-xs text-slate-400">
                <div className="flex justify-between">
                  <span>{item.label}</span>
                  <span className="font-mono text-cyan-300">{weights[item.key]}</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={weights[item.key]}
                  onChange={(e) => setWeights({ ...weights, [item.key]: Number(e.target.value) })}
                  className="mt-1.5 h-1.5 w-full cursor-pointer accent-cyan-400"
                />
              </label>
            ))}
          </div>
        )}
      </section>

      {result && (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {kpis.map((kpi) => (
            <div
              key={kpi.label}
              className={`rounded-2xl border border-indigo-950/80 border-t-2 bg-gradient-to-b ${kpi.accent} bg-[#0b1224]/90 p-4 shadow-xl`}
            >
              <p className="text-xs font-medium text-slate-300">{kpi.label}</p>
              <p className="mt-1 text-2xl font-bold text-white">{kpi.value}</p>
              <p className="mt-0.5 text-[11px] text-slate-400">{kpi.sub}</p>
            </div>
          ))}
        </section>
      )}

      <section className="grid gap-6 lg:grid-cols-2">
        <FleetForm
          vehicles={vehicles}
          selectedIds={selectedVehicleIds}
          onToggleSelect={(id) => toggleId(id, selectedVehicleIds, setSelectedVehicleIds)}
          onToggleAll={() => toggleAll(vehicles, selectedVehicleIds, setSelectedVehicleIds)}
          onAddVehicle={handleAddVehicle}
          onDeleteVehicle={handleDeleteVehicle}
        />
        <OrderForm
          orders={orders}
          selectedIds={selectedOrderIds}
          onToggleSelect={(id) => toggleId(id, selectedOrderIds, setSelectedOrderIds)}
          onToggleAll={() => toggleAll(orders, selectedOrderIds, setSelectedOrderIds)}
          onAddOrder={handleAddOrder}
          onDeleteOrder={handleDeleteOrder}
          draftPin={draftOrderPin}
          onSelectDraftLocation={setDraftOrderPin}
          onClearDraftPin={() => setDraftOrderPin(null)}
          pickMode={pickMode}
          onStartPinOnMap={() => setPickMode(pickMode === "order" ? "view" : "order")}
        />
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <RouteMap
          depot={depot}
          orders={selectedOrders.length ? selectedOrders : orders}
          vehicles={vehicles}
          avgSpeed={avgSpeed}
          trafficFactor={trafficFactor}
          result={result}
          pickMode={pickMode}
          onSetPickMode={setPickMode}
          onMapPick={handleMapPick}
          draftOrderPin={draftOrderPin}
        />
        <ComparisonCharts result={result} />
      </section>

      <RouteInsights
        depot={depot}
        orders={orders}
        vehicles={vehicles}
        avgSpeed={avgSpeed}
        trafficFactor={trafficFactor}
        result={result}
      />
    </main>
  );
}
