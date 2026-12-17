const API_BASE = "http://127.0.0.1:8000/api";

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...options.headers },
    ...options,
  });
  if (!res.ok) {
    let message = `API error (${res.status})`;
    try {
      const err = await res.json();
      if (err?.detail) {
        message = typeof err.detail === "string" ? err.detail : JSON.stringify(err.detail);
      }
    } catch {
      // Ignore non-JSON error payloads.
    }
    throw new Error(message);
  }
  return res.status === 204 ? null : res.json();
}

export const api = {
  getVehicles: () => request("/fleet/vehicles"),
  createVehicle: (data) =>
    request("/fleet/vehicles", { method: "POST", body: JSON.stringify(data) }),
  deleteVehicle: (id) => request(`/fleet/vehicles/${id}`, { method: "DELETE" }),

  getOrders: () => request("/fleet/orders"),
  createOrder: (data) =>
    request("/fleet/orders", { method: "POST", body: JSON.stringify(data) }),
  deleteOrder: (id) => request(`/fleet/orders/${id}`, { method: "DELETE" }),

  runOptimization: (data) =>
    request("/optimize/run", { method: "POST", body: JSON.stringify(data) }),
  getRuns: () => request("/optimize/runs"),
  getRunCsvUrl: (runId) => `${API_BASE}/optimize/runs/${runId}/csv`,
};
