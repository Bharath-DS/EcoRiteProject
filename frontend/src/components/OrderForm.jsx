import { useState } from "react";
import { searchPlaces } from "../utils/geocode.js";

const SAMPLE_ORDERS = [
  { customer_name: "Hub North", latitude: 13.0358, longitude: 77.597, cargo_load_kg: 320, deadline_min: 45 },
  { customer_name: "Tech Park East", latitude: 12.9784, longitude: 77.6947, cargo_load_kg: 480, deadline_min: 60 },
  { customer_name: "Warehouse South", latitude: 12.9121, longitude: 77.6446, cargo_load_kg: 650, deadline_min: 75 },
  { customer_name: "Mall West", latitude: 12.9915, longitude: 77.5521, cargo_load_kg: 290, deadline_min: 50 },
  { customer_name: "Industrial Zone", latitude: 13.0285, longitude: 77.5197, cargo_load_kg: 710, deadline_min: 95 },
  { customer_name: "Market Central", latitude: 12.9612, longitude: 77.5754, cargo_load_kg: 410, deadline_min: 40 },
  { customer_name: "Logistics SE", latitude: 12.9279, longitude: 77.6762, cargo_load_kg: 550, deadline_min: 80 },
  { customer_name: "Retail NE", latitude: 13.0156, longitude: 77.6481, cargo_load_kg: 370, deadline_min: 65 },
];

export default function OrderForm({
  orders,
  selectedIds,
  onToggleSelect,
  onToggleAll,
  onAddOrder,
  onDeleteOrder,
  draftPin,
  onSelectDraftLocation,
  onClearDraftPin,
  pickMode,
  onStartPinOnMap,
}) {
  const [customerName, setCustomerName] = useState("");
  const [cargoLoadKg, setCargoLoadKg] = useState("");
  const [deadlineMin, setDeadlineMin] = useState("");
  const [locationQuery, setLocationQuery] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);
  const [lookupError, setLookupError] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSearchPlace = async () => {
    if (!locationQuery.trim()) return;
    setSearching(true);
    setLookupError("");
    try {
      const results = await searchPlaces(locationQuery);
      if (results.length === 0) {
        setLookupError("No matching place found. Try adding city name or use Pin on Map.");
      }
      setSuggestions(results);
    } catch {
      setLookupError("Place search unavailable right now. Use 'Pin on Map' instead.");
    } finally {
      setSearching(false);
    }
  };

  const handleChooseSuggestion = (place) => {
    onSelectDraftLocation({
      latitude: place.latitude,
      longitude: place.longitude,
      label: place.shortName,
    });
    if (!customerName.trim()) {
      setCustomerName(place.shortName);
    }
    setLocationQuery(place.label);
    setSuggestions([]);
    setLookupError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!draftPin) {
      setLookupError("Please search a place name or click 'Pin on Map' first.");
      return;
    }
    if (!cargoLoadKg || !deadlineMin) return;

    const finalName = customerName.trim() || draftPin.label || "Delivery Stop";
    setBusy(true);
    setLookupError("");
    try {
      await onAddOrder({
        customer_name: finalName,
        latitude: Number(draftPin.latitude),
        longitude: Number(draftPin.longitude),
        cargo_load_kg: Number(cargoLoadKg),
        deadline_min: Number(deadlineMin),
      });
      setCustomerName("");
      setCargoLoadKg("");
      setDeadlineMin("");
      setLocationQuery("");
      setSuggestions([]);
      onClearDraftPin?.();
    } finally {
      setBusy(false);
    }
  };

  const handleSeedSamples = async () => {
    setBusy(true);
    try {
      for (const sample of SAMPLE_ORDERS) {
        await onAddOrder(sample);
      }
    } finally {
      setBusy(false);
    }
  };

  const allSelected = orders.length > 0 && selectedIds.length === orders.length;

  return (
    <div className="rounded-2xl border border-indigo-950/80 bg-[#0b1224]/90 p-5 shadow-2xl backdrop-blur">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-white">Delivery Orders</h2>
          <p className="text-xs text-slate-400">
            {selectedIds.length} of {orders.length} stops scheduled
          </p>
        </div>
        <div className="flex items-center gap-2">
          {orders.length > 0 && (
            <button
              type="button"
              onClick={onToggleAll}
              className="rounded-lg border border-indigo-900/80 bg-[#060913] px-2.5 py-1.5 text-xs text-slate-300 hover:text-white"
            >
              {allSelected ? "Clear All" : "Select All"}
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={handleSeedSamples}
            className="rounded-lg border border-cyan-700/60 bg-cyan-950/50 px-3 py-1.5 text-xs font-medium text-cyan-300 transition hover:bg-cyan-900/60 disabled:opacity-50"
          >
            + Sample Orders
          </button>
        </div>
      </div>

      {/* Location Picker (Search by Name OR Pin on Map) */}
      <div className="mb-3 space-y-2">
        <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-[190px] flex-1 text-[11px] font-medium text-slate-300">
            Search Location Name
            <div className="mt-1 flex gap-1.5">
              <input
                type="text"
                placeholder="e.g. Indiranagar, Bengaluru"
                value={locationQuery}
                onChange={(e) => setLocationQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleSearchPlace();
                  }
                }}
                className="w-full rounded-lg border border-indigo-900/80 bg-[#060913] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="button"
                disabled={searching}
                onClick={handleSearchPlace}
                className="shrink-0 rounded-lg border border-cyan-700/60 bg-cyan-950/60 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-900/60 disabled:opacity-50"
              >
                {searching ? "..." : "Find"}
              </button>
            </div>
          </label>

          <button
            type="button"
            onClick={onStartPinOnMap}
            className={`shrink-0 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
              pickMode === "order"
                ? "border-fuchsia-400 bg-fuchsia-600 text-white shadow-lg shadow-fuchsia-950/50"
                : "border-fuchsia-700/60 bg-fuchsia-950/50 text-fuchsia-200 hover:bg-fuchsia-900/60"
            }`}
          >
            {pickMode === "order" ? "Click Map Now..." : "Pin on Map"}
          </button>
        </div>

        {suggestions.length > 0 && (
          <div className="max-h-36 overflow-y-auto rounded-lg border border-cyan-800/60 bg-[#060913] text-xs shadow-xl">
            {suggestions.map((place, idx) => (
              <button
                key={`${place.latitude}-${place.longitude}-${idx}`}
                type="button"
                onClick={() => handleChooseSuggestion(place)}
                className="block w-full border-b border-indigo-950/70 px-3 py-2 text-left text-slate-200 last:border-none hover:bg-cyan-950/50"
              >
                <span className="font-semibold text-cyan-300">{place.shortName}</span>
                <span className="ml-1.5 text-[11px] text-slate-400">{place.label}</span>
              </button>
            ))}
          </div>
        )}

        {draftPin ? (
          <div className="flex items-center justify-between rounded-lg border border-fuchsia-700/50 bg-fuchsia-950/30 px-3 py-1.5 text-xs">
            <span className="truncate text-fuchsia-200">
              Pinned Location:{" "}
              <strong className="text-white">{draftPin.label || "Selected Map Point"}</strong>
              <span className="ml-2 font-mono text-[10px] text-fuchsia-300/80">
                ({draftPin.latitude.toFixed(4)}, {draftPin.longitude.toFixed(4)})
              </span>
            </span>
            <button
              type="button"
              onClick={onClearDraftPin}
              className="ml-2 shrink-0 text-[11px] text-slate-400 hover:text-white"
            >
              Clear
            </button>
          </div>
        ) : (
          <p className="text-[11px] text-slate-400">
            Search a place name or click <span className="text-fuchsia-300">Pin on Map</span>—no manual lat/lng typing required.
          </p>
        )}

        {lookupError && <p className="text-xs text-rose-300">{lookupError}</p>}
      </div>

      {/* Order Details */}
      <form onSubmit={handleSubmit} className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className="col-span-2 text-[11px] font-medium text-slate-300 sm:col-span-2">
          Stop / Customer Name
          <input
            type="text"
            placeholder="e.g. Koramangala Hub"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-indigo-900/80 bg-[#060913] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
          />
        </label>

        <label className="text-[11px] font-medium text-slate-300">
          Cargo Weight (kg)
          <input
            type="number"
            min="1"
            step="any"
            placeholder="e.g. 350"
            value={cargoLoadKg}
            onChange={(e) => setCargoLoadKg(e.target.value)}
            className="mt-1 w-full rounded-lg border border-indigo-900/80 bg-[#060913] px-2.5 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
            required
          />
        </label>

        <div className="flex items-end gap-2">
          <label className="w-full text-[11px] font-medium text-slate-300">
            Deadline (min)
            <input
              type="number"
              min="1"
              step="1"
              placeholder="e.g. 60"
              value={deadlineMin}
              onChange={(e) => setDeadlineMin(e.target.value)}
              className="mt-1 w-full rounded-lg border border-indigo-900/80 bg-[#060913] px-2.5 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
              required
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="shrink-0 rounded-lg bg-gradient-to-r from-sky-600 to-cyan-600 px-3.5 py-2 text-sm font-semibold text-white transition hover:from-sky-500 hover:to-cyan-500 disabled:opacity-50"
          >
            Add
          </button>
        </div>
      </form>

      <div className="max-h-56 overflow-y-auto rounded-xl border border-indigo-950/90 bg-[#060913]/70">
        {orders.length === 0 ? (
          <p className="p-5 text-center text-xs text-slate-500">
            No orders added yet. Search/pin a stop above or click{" "}
            <span className="text-cyan-400">+ Sample Orders</span>.
          </p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-[#111a33] text-slate-300">
              <tr>
                <th className="p-2.5">Use</th>
                <th className="p-2.5">Location / Customer</th>
                <th className="p-2.5">Pinned GPS</th>
                <th className="p-2.5">Load</th>
                <th className="p-2.5">Deadline</th>
                <th className="p-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-indigo-950/70">
              {orders.map((o) => (
                <tr key={o.id} className="transition hover:bg-indigo-950/35">
                  <td className="p-2.5">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(o.id)}
                      onChange={() => onToggleSelect(o.id)}
                      className="h-3.5 w-3.5 cursor-pointer accent-cyan-500"
                    />
                  </td>
                  <td className="p-2.5 font-medium text-white">
                    <span className="mr-1.5 text-[10px] text-slate-400">#{o.id}</span>
                    {o.customer_name}
                  </td>
                  <td className="p-2.5 font-mono text-[11px] text-slate-400">
                    {o.latitude.toFixed(3)}, {o.longitude.toFixed(3)}
                  </td>
                  <td className="p-2.5 font-mono text-[11px] text-slate-300">{o.cargo_load_kg} kg</td>
                  <td className="p-2.5 text-slate-300">{o.deadline_min} min</td>
                  <td className="p-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => onDeleteOrder(o.id)}
                      className="text-rose-400 transition hover:text-rose-300"
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
