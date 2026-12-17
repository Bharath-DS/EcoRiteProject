const EARTH_RADIUS_KM = 6371.0;

export const ROUTE_COLORS = [
  "#10b981",
  "#38bdf8",
  "#f59e0b",
  "#ec4899",
  "#a78bfa",
  "#fb7185",
];

export function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function computeBearingDeg(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const toDeg = (rad) => (rad * 180) / Math.PI;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dLam = toRad(lng2 - lng1);
  const y = Math.sin(dLam) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLam);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function getEffectiveSpeedKmh(avgSpeed, trafficFactor) {
  return Math.max(Number(avgSpeed) / Math.max(Number(trafficFactor), 0.5), 5.0);
}

/**
 * Build stop-by-stop timeline segments and ETAs for a single vehicle route.
 */
export function buildRouteTimeline(depot, route, orderMap, vehicleMap, effectiveSpeedKmh, color) {
  const vehicle = vehicleMap.get(route.vehicle_id);
  const points = [
    {
      lat: Number(depot.latitude),
      lng: Number(depot.longitude),
      label: "Depot",
      orderId: null,
      loadKg: 0,
      deadlineMin: null,
    },
  ];

  for (const oid of route.order_sequence) {
    const order = orderMap.get(oid);
    if (order) {
      points.push({
        lat: order.latitude,
        lng: order.longitude,
        label: `#${order.id} ${order.customer_name}`,
        orderId: order.id,
        loadKg: order.cargo_load_kg,
        deadlineMin: order.deadline_min,
      });
    }
  }

  points.push({
    lat: Number(depot.latitude),
    lng: Number(depot.longitude),
    label: "Depot",
    orderId: null,
    loadKg: 0,
    deadlineMin: null,
  });

  const segments = [];
  let elapsedMin = 0;
  let remainingLoadKg = points.reduce((sum, p) => sum + p.loadKg, 0);

  for (let i = 0; i < points.length - 1; i++) {
    const from = points[i];
    const to = points[i + 1];
    const distKm = haversineKm(from.lat, from.lng, to.lat, to.lng);
    const durationMin = (distKm / effectiveSpeedKmh) * 60;
    const startMin = elapsedMin;
    const endMin = elapsedMin + durationMin;

    segments.push({
      from,
      to,
      distKm,
      startMin,
      endMin,
      bearingDeg: computeBearingDeg(from.lat, from.lng, to.lat, to.lng),
      loadKg: remainingLoadKg,
      stopIndex: to.orderId ? i + 1 : null,
    });

    elapsedMin = endMin;
    remainingLoadKg = Math.max(0, remainingLoadKg - to.loadKg);
  }

  return {
    vehicleId: route.vehicle_id,
    vehicleName: route.vehicle_name,
    vehicleType: vehicle?.vehicle_type || "van",
    fuelType: vehicle?.fuel_type || "diesel",
    capacityKg: vehicle?.capacity_kg || 0,
    color,
    route,
    segments,
    totalDurationMin: elapsedMin,
  };
}

/**
 * Sample a vehicle's interpolated GPS position, heading, and status at simTimeMin.
 */
export function sampleVehicleState(timeline, simTimeMin) {
  const { segments, totalDurationMin } = timeline;
  if (!segments.length) return null;

  if (simTimeMin <= 0) {
    const first = segments[0];
    return {
      position: [first.from.lat, first.from.lng],
      headingDeg: first.bearingDeg,
      legLabel: `Departing Depot → ${first.to.label}`,
      loadKg: first.loadKg,
      progressPct: 0,
      finished: false,
    };
  }

  if (simTimeMin >= totalDurationMin) {
    const last = segments[segments.length - 1];
    return {
      position: [last.to.lat, last.to.lng],
      headingDeg: last.bearingDeg,
      legLabel: "Completed • Returned to Depot",
      loadKg: 0,
      progressPct: 100,
      finished: true,
    };
  }

  const seg = segments.find((s) => simTimeMin >= s.startMin && simTimeMin <= s.endMin) || segments[segments.length - 1];
  const span = Math.max(seg.endMin - seg.startMin, 1e-6);
  const t = Math.min(1, Math.max(0, (simTimeMin - seg.startMin) / span));

  const lat = seg.from.lat + (seg.to.lat - seg.from.lat) * t;
  const lng = seg.from.lng + (seg.to.lng - seg.from.lng) * t;

  return {
    position: [lat, lng],
    headingDeg: seg.bearingDeg,
    legLabel: seg.to.orderId ? `En route → ${seg.to.label}` : "Returning → Depot",
    loadKg: seg.loadKg,
    progressPct: Math.round((simTimeMin / Math.max(totalDurationMin, 1e-6)) * 100),
    finished: false,
  };
}

/**
 * Compute per-order assignment metadata (vehicle, stop #, ETA, on-time status) for map popups.
 */
export function buildStopLookup(plan, depot, orderMap, vehicleMap, effectiveSpeedKmh) {
  const lookup = new Map();
  if (!plan?.routes) return lookup;

  plan.routes.forEach((route, idx) => {
    const color = ROUTE_COLORS[idx % ROUTE_COLORS.length];
    const timeline = buildRouteTimeline(depot, route, orderMap, vehicleMap, effectiveSpeedKmh, color);
    const totalStops = route.order_sequence.length;

    timeline.segments.forEach((seg) => {
      if (!seg.to.orderId) return;
      lookup.set(seg.to.orderId, {
        vehicleId: route.vehicle_id,
        vehicleName: route.vehicle_name,
        vehicleType: timeline.vehicleType,
        color,
        stopNumber: seg.stopIndex,
        totalStops,
        etaMin: Math.round(seg.endMin * 10) / 10,
        legDistKm: Math.round(seg.distKm * 100) / 100,
        isLate: seg.to.deadlineMin != null && seg.endMin > seg.to.deadlineMin,
      });
    });
  });

  return lookup;
}
