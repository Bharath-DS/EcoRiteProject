import { useEffect, useMemo, useState } from "react";
import L from "leaflet";
import {
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import {
  ROUTE_COLORS,
  buildRouteTimeline,
  buildStopLookup,
  getEffectiveSpeedKmh,
  sampleVehicleState,
} from "../utils/routeGeo.js";

function buildPolylineCoords(depot, orderSequence, orderMap) {
  const coords = [[Number(depot.latitude), Number(depot.longitude)]];
  for (const oid of orderSequence) {
    const order = orderMap.get(oid);
    if (order) coords.push([order.latitude, order.longitude]);
  }
  coords.push([Number(depot.latitude), Number(depot.longitude)]);
  return coords;
}

function createDepotIcon() {
  return L.divIcon({
    className: "qfleet-div-icon",
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    html: `
      <div class="depot-pulse flex h-[36px] w-[36px] items-center justify-center rounded-full border-2 border-amber-300 bg-[#0b1224] text-amber-400 shadow-lg">
        <svg viewBox="0 0 24 24" class="h-4 w-4 fill-current">
          <path d="M12 3 2 9v12h6v-6h8v6h6V9L12 3zm0 2.3L19 9.5V19h-2v-6H7v6H5V9.5l7-4.2z"/>
        </svg>
      </div>
    `,
  });
}

function createDraftPinIcon() {
  return L.divIcon({
    className: "qfleet-div-icon",
    iconSize: [30, 38],
    iconAnchor: [15, 34],
    html: `
      <div class="draft-pin-bounce flex flex-col items-center">
        <div class="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-gradient-to-br from-fuchsia-500 to-violet-600 text-[11px] font-bold text-white shadow-lg">
          +
        </div>
        <div class="h-2 w-0.5 bg-fuchsia-300"></div>
      </div>
    `,
  });
}

function createStopIcon(label, color, isLate) {
  const ring = isLate ? "border-rose-400 ring-2 ring-rose-500/60" : "border-white/90";
  return L.divIcon({
    className: "qfleet-div-icon",
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    html: `
      <div style="background:${color}" class="flex h-[26px] w-[26px] items-center justify-center rounded-full border-2 ${ring} text-[11px] font-bold text-slate-950 shadow-md">
        ${label}
      </div>
    `,
  });
}

function createTruckIcon(color, headingDeg, vehicleType) {
  const isHeavy = vehicleType === "heavy_truck";
  const isLight = vehicleType === "light_truck";
  const lengthPx = isHeavy ? 38 : isLight ? 34 : 30;
  const cargoHeight = isHeavy ? 20 : isLight ? 17 : 14;

  return L.divIcon({
    className: "qfleet-div-icon",
    iconSize: [40, 40],
    iconAnchor: [20, 20],
    html: `
      <div style="transform: rotate(${headingDeg}deg); transition: transform 90ms linear;" class="flex h-10 w-10 items-center justify-center drop-shadow-[0_3px_6px_rgba(0,0,0,0.65)]">
        <svg width="${lengthPx}" height="${lengthPx}" viewBox="0 0 36 36" fill="none">
          <rect x="11" y="3" width="14" height="9" rx="3" fill="#f8fafc" stroke="#0f172a" stroke-width="1.5"/>
          <rect x="13" y="4.5" width="10" height="3.5" rx="1" fill="#38bdf8"/>
          <circle cx="13" cy="3.5" r="1" fill="#fde047"/>
          <circle cx="23" cy="3.5" r="1" fill="#fde047"/>
          <rect x="10" y="12" width="16" height="${cargoHeight}" rx="2.5" fill="${color}" stroke="#0f172a" stroke-width="1.5"/>
          <line x1="14" y1="14" x2="14" y2="${10 + cargoHeight}" stroke="rgba(15,23,42,0.35)" stroke-width="1.2"/>
          <line x1="22" y1="14" x2="22" y2="${10 + cargoHeight}" stroke="rgba(15,23,42,0.35)" stroke-width="1.2"/>
          <rect x="8.5" y="6" width="2" height="4.5" rx="0.8" fill="#0f172a"/>
          <rect x="25.5" y="6" width="2" height="4.5" rx="0.8" fill="#0f172a"/>
          <rect x="8.5" y="${12 + cargoHeight - 5}" width="2" height="4.5" rx="0.8" fill="#0f172a"/>
          <rect x="25.5" y="${12 + cargoHeight - 5}" width="2" height="4.5" rx="0.8" fill="#0f172a"/>
        </svg>
      </div>
    `,
  });
}

function FitMapBounds({ depot, orders, pickMode }) {
  const map = useMap();
  useEffect(() => {
    // Avoid snapping view while user is actively panning to pin a location.
    if (pickMode !== "view") return;
    const pts = [[Number(depot.latitude), Number(depot.longitude)]];
    orders.forEach((o) => pts.push([o.latitude, o.longitude]));
    if (pts.length > 1) {
      map.fitBounds(pts, { padding: [36, 36], maxZoom: 13 });
    } else {
      map.setView(pts[0], 12);
    }
  }, [map, depot.latitude, depot.longitude, orders, pickMode]);
  return null;
}

function MapClickHandler({ pickMode, onMapPick }) {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    if (pickMode !== "view") {
      el.classList.add("map-pin-cursor");
    } else {
      el.classList.remove("map-pin-cursor");
    }
  }, [map, pickMode]);

  useMapEvents({
    click(e) {
      if (pickMode === "view") return;
      onMapPick(pickMode, Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
    },
  });

  return null;
}

export default function RouteMap({
  depot,
  orders,
  vehicles = [],
  avgSpeed = 40,
  trafficFactor = 1.2,
  result,
  pickMode = "view",
  onSetPickMode,
  onMapPick,
  draftOrderPin = null,
}) {
  const [viewMode, setViewMode] = useState("qpso");
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMult, setSpeedMult] = useState(2);
  const [simTimeMin, setSimTimeMin] = useState(0);

  const orderMap = useMemo(() => new Map(orders.map((o) => [o.id, o])), [orders]);
  const vehicleMap = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles]);
  const effectiveSpeedKmh = getEffectiveSpeedKmh(avgSpeed, trafficFactor);

  const qpsoLookup = useMemo(
    () => buildStopLookup(result?.qpso, depot, orderMap, vehicleMap, effectiveSpeedKmh),
    [result, depot, orderMap, vehicleMap, effectiveSpeedKmh]
  );
  const baselineLookup = useMemo(
    () => buildStopLookup(result?.baseline, depot, orderMap, vehicleMap, effectiveSpeedKmh),
    [result, depot, orderMap, vehicleMap, effectiveSpeedKmh]
  );

  const activePlan = viewMode === "baseline" ? result?.baseline : result?.qpso;

  const timelines = useMemo(() => {
    if (!activePlan?.routes) return [];
    return activePlan.routes
      .map((route, idx) =>
        route.order_sequence.length > 0
          ? buildRouteTimeline(
              depot,
              route,
              orderMap,
              vehicleMap,
              effectiveSpeedKmh,
              ROUTE_COLORS[idx % ROUTE_COLORS.length]
            )
          : null
      )
      .filter(Boolean);
  }, [activePlan, depot, orderMap, vehicleMap, effectiveSpeedKmh]);

  const maxDurationMin = useMemo(
    () => Math.max(0, ...timelines.map((t) => t.totalDurationMin)),
    [timelines]
  );

  useEffect(() => {
    if (result && maxDurationMin > 0) {
      setSimTimeMin(0);
      setIsPlaying(true);
    } else {
      setIsPlaying(false);
      setSimTimeMin(0);
    }
  }, [result, viewMode, maxDurationMin]);

  useEffect(() => {
    if (!isPlaying || maxDurationMin <= 0) return;
    let frameId;
    let lastTs = performance.now();

    const step = (now) => {
      const dtSec = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      const deltaMin = dtSec * 10 * speedMult;
      setSimTimeMin((prev) => {
        const next = prev + deltaMin;
        if (next >= maxDurationMin) {
          setIsPlaying(false);
          return maxDurationMin;
        }
        return next;
      });
      frameId = requestAnimationFrame(step);
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [isPlaying, speedMult, maxDurationMin]);

  const depotIcon = useMemo(() => createDepotIcon(), []);
  const draftPinIcon = useMemo(() => createDraftPinIcon(), []);
  const showQpso = result && (viewMode === "qpso" || viewMode === "both");
  const showBaseline = result && (viewMode === "baseline" || viewMode === "both");
  const totalCargoKg = useMemo(
    () => orders.reduce((sum, o) => sum + Number(o.cargo_load_kg || 0), 0),
    [orders]
  );

  const truckStates = useMemo(
    () =>
      timelines.map((tl) => ({
        timeline: tl,
        state: sampleVehicleState(tl, simTimeMin),
      })),
    [timelines, simTimeMin]
  );

  return (
    <div className="rounded-2xl border border-indigo-950/80 bg-[#0b1224]/90 p-5 shadow-2xl backdrop-blur">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-white">Live Route Navigation & Map Pinning</h2>
          <p className="text-xs text-slate-400">
            Click stops for ETA telemetry or switch to Pin mode to place Depot / Orders directly
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Map Pinning Mode Bar */}
          <div className="flex rounded-lg border border-indigo-900/70 bg-[#060913] p-0.5 text-xs">
            {[
              { id: "view", label: "Inspect", activeClass: "bg-sky-600 text-white" },
              { id: "depot", label: "Pin Depot", activeClass: "bg-amber-500 text-slate-950 font-semibold" },
              { id: "order", label: "Pin Stop", activeClass: "bg-fuchsia-600 text-white font-semibold" },
            ].map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => onSetPickMode?.(mode.id)}
                className={`rounded-md px-2.5 py-1 transition ${
                  pickMode === mode.id
                    ? mode.activeClass
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          {/* Route Layer Toggle */}
          <div className="flex rounded-lg border border-indigo-900/70 bg-[#060913] p-0.5 text-xs">
            {[
              { id: "qpso", label: "QPSO" },
              { id: "baseline", label: "Baseline" },
              { id: "both", label: "Overlay" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id)}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  viewMode === tab.id
                    ? "bg-emerald-600 text-white shadow"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {pickMode !== "view" && (
        <div className="mb-3 flex items-center justify-between rounded-xl border border-fuchsia-500/40 bg-fuchsia-950/35 px-3.5 py-2 text-xs text-fuchsia-200">
          <span>
            {pickMode === "depot"
              ? "Click anywhere on the map to relocate the Central Dispatch Depot."
              : "Click anywhere on the map to pin the location for your new Delivery Order."}
          </span>
          <button
            type="button"
            onClick={() => onSetPickMode?.("view")}
            className="rounded-md border border-fuchsia-500/40 bg-fuchsia-950/70 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-fuchsia-900"
          >
            Done
          </button>
        </div>
      )}

      <div className="relative h-[26rem] overflow-hidden rounded-xl border border-indigo-950/90">
        <MapContainer
          center={[Number(depot.latitude), Number(depot.longitude)]}
          zoom={12}
          className="h-full w-full"
        >
          <TileLayer
            attribution="&copy; OpenStreetMap contributors"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <FitMapBounds depot={depot} orders={orders} pickMode={pickMode} />
          <MapClickHandler pickMode={pickMode} onMapPick={onMapPick} />

          {/* Depot Marker */}
          <Marker position={[Number(depot.latitude), Number(depot.longitude)]} icon={depotIcon}>
            <Tooltip direction="top" offset={[0, -16]} className="qfleet-tooltip">
              {depot.name || "Central Depot"}
            </Tooltip>
            <Popup>
              <div className="min-w-[195px] space-y-1.5 text-xs">
                <p className="font-bold text-amber-400">{depot.name || "Central Dispatch Depot"}</p>
                <p className="text-slate-300">
                  Coords: {Number(depot.latitude).toFixed(4)}, {Number(depot.longitude).toFixed(4)}
                </p>
                <p className="text-slate-300">
                  Active Stops: {orders.length} ({totalCargoKg} kg total)
                </p>
                <p className="text-slate-300">
                  Effective Speed: {effectiveSpeedKmh.toFixed(1)} km/h
                </p>
                {result && (
                  <div className="mt-1 border-t border-slate-700 pt-1 text-[11px] text-emerald-300">
                    QPSO: {result.qpso.total_distance_km} km • {result.qpso.total_fuel_liters} L
                  </div>
                )}
              </div>
            </Popup>
          </Marker>

          {/* Draft Pinned New Order Preview */}
          {draftOrderPin && (
            <Marker
              position={[draftOrderPin.latitude, draftOrderPin.longitude]}
              icon={draftPinIcon}
              zIndexOffset={900}
            >
              <Tooltip permanent direction="top" offset={[0, -34]} className="qfleet-tooltip">
                New Stop: {draftOrderPin.label || "Pinned Location"}
              </Tooltip>
            </Marker>
          )}

          {/* Delivery Stop Markers with Rich Telemetry */}
          {orders.map((order) => {
            const qInfo = qpsoLookup.get(order.id);
            const bInfo = baselineLookup.get(order.id);
            const activeInfo = viewMode === "baseline" ? bInfo : qInfo;
            const badgeLabel = activeInfo ? `${activeInfo.stopNumber}` : `#${order.id}`;
            const badgeColor = activeInfo ? activeInfo.color : "#38bdf8";
            const isLate = activeInfo?.isLate || false;

            return (
              <Marker
                key={order.id}
                position={[order.latitude, order.longitude]}
                icon={createStopIcon(badgeLabel, badgeColor, isLate)}
              >
                <Tooltip direction="top" offset={[0, -12]} className="qfleet-tooltip">
                  <span>
                    #{order.id} {order.customer_name}
                    {activeInfo ? ` • Stop ${activeInfo.stopNumber} (ETA ${activeInfo.etaMin}m)` : ""}
                  </span>
                </Tooltip>
                <Popup>
                  <div className="min-w-[220px] space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-700 pb-1.5">
                      <span className="font-bold text-white">
                        #{order.id} {order.customer_name}
                      </span>
                      {activeInfo && (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            activeInfo.isLate
                              ? "bg-rose-500/20 text-rose-300"
                              : "bg-emerald-500/20 text-emerald-300"
                          }`}
                        >
                          {activeInfo.isLate ? "Late Risk" : "On Time"}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-1 text-[11px] text-slate-300">
                      <span>Cargo Load:</span>
                      <span className="text-right font-medium text-white">{order.cargo_load_kg} kg</span>
                      <span>Deadline:</span>
                      <span className="text-right font-medium text-white">{order.deadline_min} min</span>
                      <span>GPS:</span>
                      <span className="text-right font-mono text-[10px] text-slate-300">
                        {order.latitude.toFixed(4)}, {order.longitude.toFixed(4)}
                      </span>
                    </div>

                    {(qInfo || bInfo) && (
                      <div className="space-y-1 border-t border-slate-700 pt-1.5 text-[11px]">
                        {qInfo && (
                          <div className="rounded bg-emerald-950/50 px-2 py-1">
                            <span className="font-semibold text-emerald-300">QPSO:</span>{" "}
                            <span className="text-slate-200">
                              {qInfo.vehicleName} (Stop {qInfo.stopNumber}/{qInfo.totalStops}) • ETA{" "}
                              {qInfo.etaMin} min
                            </span>
                          </div>
                        )}
                        {bInfo && (
                          <div className="rounded bg-slate-800/80 px-2 py-1">
                            <span className="font-semibold text-slate-300">Baseline:</span>{" "}
                            <span className="text-slate-300">
                              {bInfo.vehicleName} (Stop {bInfo.stopNumber}/{bInfo.totalStops}) • ETA{" "}
                              {bInfo.etaMin} min
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </Popup>
              </Marker>
            );
          })}

          {showBaseline &&
            result.baseline.routes.map((route, idx) =>
              route.order_sequence.length > 0 ? (
                <Polyline
                  key={`base-${route.vehicle_id}`}
                  positions={buildPolylineCoords(depot, route.order_sequence, orderMap)}
                  pathOptions={{
                    color: ROUTE_COLORS[idx % ROUTE_COLORS.length],
                    weight: 3,
                    opacity: 0.55,
                    dashArray: "6, 8",
                  }}
                />
              ) : null
            )}

          {showQpso &&
            result.qpso.routes.map((route, idx) =>
              route.order_sequence.length > 0 ? (
                <Polyline
                  key={`qpso-${route.vehicle_id}`}
                  positions={buildPolylineCoords(depot, route.order_sequence, orderMap)}
                  pathOptions={{
                    color: ROUTE_COLORS[idx % ROUTE_COLORS.length],
                    weight: 4,
                    opacity: 0.92,
                  }}
                />
              ) : null
            )}

          {truckStates.map(({ timeline, state }) =>
            state ? (
              <Marker
                key={`truck-${timeline.vehicleId}`}
                position={state.position}
                zIndexOffset={1000}
                icon={createTruckIcon(timeline.color, state.headingDeg, timeline.vehicleType)}
              >
                <Tooltip direction="top" offset={[0, -16]} className="qfleet-tooltip">
                  {timeline.vehicleName} • {state.legLabel}
                </Tooltip>
                <Popup>
                  <div className="min-w-[180px] space-y-1 text-xs">
                    <p className="font-bold text-white">{timeline.vehicleName}</p>
                    <p className="text-emerald-300">{state.legLabel}</p>
                    <p className="text-slate-300">Current Cargo: {state.loadKg} kg</p>
                    <p className="text-slate-300">Route Progress: {state.progressPct}%</p>
                  </div>
                </Popup>
              </Marker>
            ) : null
          )}
        </MapContainer>
      </div>

      {result && maxDurationMin > 0 && (
        <div className="mt-3 space-y-2.5 rounded-xl border border-indigo-950/90 bg-[#060913]/90 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (simTimeMin >= maxDurationMin) setSimTimeMin(0);
                  setIsPlaying((p) => !p);
                }}
                className="rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 px-3 py-1 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500"
              >
                {isPlaying ? "Pause" : simTimeMin >= maxDurationMin ? "Replay Trucks" : "Play Trucks"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setSimTimeMin(0);
                }}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-300 hover:text-white"
              >
                Reset
              </button>
              <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-[11px]">
                {[1, 2, 4].map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => setSpeedMult(spd)}
                    className={`rounded px-1.5 py-0.5 font-medium ${
                      speedMult === spd ? "bg-sky-600 text-white" : "text-slate-400 hover:text-white"
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>

            <span className="font-mono text-xs text-cyan-300">
              {simTimeMin.toFixed(1)} / {maxDurationMin.toFixed(1)} min
            </span>
          </div>

          <input
            type="range"
            min={0}
            max={maxDurationMin}
            step={0.1}
            value={simTimeMin}
            onChange={(e) => {
              setIsPlaying(false);
              setSimTimeMin(Number(e.target.value));
            }}
            className="h-1.5 w-full cursor-pointer accent-emerald-400"
          />

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {truckStates.map(({ timeline, state }) => (
              <div
                key={`status-${timeline.vehicleId}`}
                className="flex items-center justify-between rounded-lg border border-indigo-950/80 bg-[#0b1224]/90 px-2.5 py-1.5 text-[11px]"
              >
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5 font-semibold text-white">
                    <span
                      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: timeline.color }}
                    />
                    <span className="truncate">{timeline.vehicleName}</span>
                  </div>
                  <p className="truncate text-[10px] text-slate-400">{state?.legLabel}</p>
                </div>
                <div className="shrink-0 text-right font-mono text-[10px] text-emerald-300">
                  <div>{state?.progressPct ?? 0}%</div>
                  <div className="text-slate-400">{state?.loadKg ?? 0} kg</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
