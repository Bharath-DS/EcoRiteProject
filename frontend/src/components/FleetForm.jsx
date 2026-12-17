import { useState } from "react";

const SAMPLE_VEHICLES = [
  { name: "Van Alpha", vehicle_type: "van", curb_weight_kg: 2100, capacity_kg: 1200, fuel_type: "diesel" },
  { name: "Light Truck Beta", vehicle_type: "light_truck", curb_weight_kg: 4200, capacity_kg: 3200, fuel_type: "diesel" },
  { name: "Petrol Van Gamma", vehicle_type: "van", curb_weight_kg: 1950, capacity_kg: 1000, fuel_type: "petrol" },
];

const INITIAL_FORM = {
  name: "",
  vehicle_type: "van",
  curb_weight_kg: "",
  capacity_kg: "",
  fuel_type: "diesel",
};

const TYPE_LABELS = {
  van: "Van",
  light_truck: "Light Truck",
  heavy_truck: "Heavy Truck",
};

export default function FleetForm({
  vehicles,
  selectedIds,
  onToggleSelect,
  onToggleAll,
  onAddVehicle,
  onDeleteVehicle,
}) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.curb_weight_kg || !form.capacity_kg) return;
    setBusy(true);
    try {
      await onAddVehicle({
        name: form.name.trim(),
        vehicle_type: form.vehicle_type,
        curb_weight_kg: Number(form.curb_weight_kg),
        capacity_kg: Number(form.capacity_kg),
        fuel_type: form.fuel_type,
      });
      setForm(INITIAL_FORM);
    } finally {
      setBusy(false);
    }
  };

  const handleSeedSamples = async () => {
    setBusy(true);
    try {
      for (const sample of SAMPLE_VEHICLES) {
        await onAddVehicle(sample);
      }
    } finally {
      setBusy(false);
    }
  };

  const allSelected = vehicles.length > 0 && selectedIds.length === vehicles.length;

  return (
    <div className="rounded-2xl border border-indigo-950/80 bg-[#0b1224]/90 p-5 shadow-2xl backdrop-blur">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-white">Fleet Vehicles</h2>
          <p className="text-xs text-slate-400">
            {selectedIds.length} of {vehicles.length} active for routing
          </p>
        </div>
        <div className="flex items-center gap-2">
          {vehicles.length > 0 && (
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
            className="rounded-lg border border-emerald-700/60 bg-emerald-950/50 px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-900/60 disabled:opacity-50"
          >
            + Sample Fleet
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-6">
        <label className="col-span-2 text-[11px] font-medium text-slate-300 sm:col-span-2">
          Vehicle Name
          <input
            type="text"
            placeholder="e.g. Express Van 01"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="mt-1 w-full rounded-lg border border-indigo-900/80 bg-[#060913] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
            required
          />
        </label>

        <label className="text-[11px] font-medium text-slate-300">
          Vehicle Type
          <select
            value={form.vehicle_type}
            onChange={(e) => setForm({ ...form, vehicle_type: e.target.value })}
            className="mt-1 w-full rounded-lg border border-indigo-900/80 bg-[#060913] px-2.5 py-2 text-sm text-white focus:border-emerald-400 focus:outline-none"
          >
            <option value="van">Van</option>
            <option value="light_truck">Light Truck</option>
            <option value="heavy_truck">Heavy Truck</option>
          </select>
        </label>

        <label className="text-[11px] font-medium text-slate-300">
          Curb Weight (kg)
          <input
            type="number"
            min="1"
            step="any"
            placeholder="e.g. 2100"
            value={form.curb_weight_kg}
            onChange={(e) => setForm({ ...form, curb_weight_kg: e.target.value })}
            className="mt-1 w-full rounded-lg border border-indigo-900/80 bg-[#060913] px-2.5 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
            required
          />
        </label>

        <label className="text-[11px] font-medium text-slate-300">
          Max Cargo (kg)
          <input
            type="number"
            min="1"
            step="any"
            placeholder="e.g. 1200"
            value={form.capacity_kg}
            onChange={(e) => setForm({ ...form, capacity_kg: e.target.value })}
            className="mt-1 w-full rounded-lg border border-indigo-900/80 bg-[#060913] px-2.5 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
            required
          />
        </label>

        <div className="col-span-2 flex items-end gap-2 sm:col-span-1">
          <label className="w-full text-[11px] font-medium text-slate-300">
            Fuel Type
            <select
              value={form.fuel_type}
              onChange={(e) => setForm({ ...form, fuel_type: e.target.value })}
              className="mt-1 w-full rounded-lg border border-indigo-900/80 bg-[#060913] px-2 py-2 text-sm text-white focus:border-emerald-400 focus:outline-none"
            >
              <option value="diesel">Diesel</option>
              <option value="petrol">Petrol</option>
            </select>
          </label>
          <button
            type="submit"
            disabled={busy}
            className="shrink-0 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 px-3.5 py-2 text-sm font-semibold text-white transition hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50"
          >
            Add
          </button>
        </div>
      </form>

      <div className="max-h-56 overflow-y-auto rounded-xl border border-indigo-950/90 bg-[#060913]/70">
        {vehicles.length === 0 ? (
          <p className="p-5 text-center text-xs text-slate-500">
            No vehicles added yet. Fill in vehicle details above or click{" "}
            <span className="text-emerald-400">+ Sample Fleet</span>.
          </p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-[#111a33] text-slate-300">
              <tr>
                <th className="p-2.5">Use</th>
                <th className="p-2.5">Name</th>
                <th className="p-2.5">Type</th>
                <th className="p-2.5">Curb / Max Cap</th>
                <th className="p-2.5">Fuel</th>
                <th className="p-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-indigo-950/70">
              {vehicles.map((v) => (
                <tr key={v.id} className="transition hover:bg-indigo-950/35">
                  <td className="p-2.5">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(v.id)}
                      onChange={() => onToggleSelect(v.id)}
                      className="h-3.5 w-3.5 cursor-pointer accent-emerald-500"
                    />
                  </td>
                  <td className="p-2.5 font-medium text-white">{v.name}</td>
                  <td className="p-2.5">
                    <span className="rounded bg-indigo-950/80 px-1.5 py-0.5 text-[11px] text-indigo-200">
                      {TYPE_LABELS[v.vehicle_type] || v.vehicle_type}
                    </span>
                  </td>
                  <td className="p-2.5 font-mono text-[11px] text-slate-300">
                    {v.curb_weight_kg} / {v.capacity_kg} kg
                  </td>
                  <td className="p-2.5">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[11px] font-medium capitalize ${
                        v.fuel_type === "diesel"
                          ? "bg-amber-500/15 text-amber-300"
                          : "bg-cyan-500/15 text-cyan-300"
                      }`}
                    >
                      {v.fuel_type}
                    </span>
                  </td>
                  <td className="p-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => onDeleteVehicle(v.id)}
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
