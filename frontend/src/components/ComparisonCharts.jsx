import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  PointElement,
  Title,
  Tooltip,
} from "chart.js";
import { Bar, Scatter } from "react-chartjs-2";
import { api } from "../api/client.js";

ChartJS.register(CategoryScale, LinearScale, BarElement, PointElement, Title, Tooltip, Legend);

export default function ComparisonCharts({ result }) {
  if (!result) {
    return (
      <div className="flex h-full min-h-[28rem] flex-col items-center justify-center rounded-2xl border border-indigo-950/80 bg-[#0b1224]/90 p-6 text-center shadow-2xl backdrop-blur">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-emerald-500/40 bg-emerald-950/50 text-emerald-400">
          <svg viewBox="0 0 24 24" className="h-6 w-6 fill-none stroke-current" strokeWidth="1.8">
            <path d="M4 19h16M7 16V9m5 7V5m5 11v-4" strokeLinecap="round" />
          </svg>
        </div>
        <h2 className="text-lg font-semibold text-white">Baseline vs. QPSO Comparison</h2>
        <p className="mt-2 max-w-sm text-sm text-slate-400">
          Select vehicles and delivery orders, then click{" "}
          <span className="font-medium text-emerald-400">Run QPSO Optimization</span> to compare
          ML-predicted fuel usage, CO₂ emissions, and Pareto trade-offs.
        </p>
      </div>
    );
  }

  const { baseline, qpso, pareto_front, run_id } = result;

  const barData = {
    labels: ["Distance (km)", "Fuel (L)", "Fuel Cost ($)", "CO₂ (kg)"],
    datasets: [
      {
        label: "Baseline NN",
        data: [
          baseline.total_distance_km,
          baseline.total_fuel_liters,
          baseline.total_fuel_cost,
          baseline.total_co2_kg,
        ],
        backgroundColor: "rgba(148, 163, 184, 0.65)",
        borderRadius: 6,
      },
      {
        label: "QPSO Optimized",
        data: [
          qpso.total_distance_km,
          qpso.total_fuel_liters,
          qpso.total_fuel_cost,
          qpso.total_co2_kg,
        ],
        backgroundColor: "rgba(16, 185, 129, 0.9)",
        borderRadius: 6,
      },
    ],
  };

  const paretoData = {
    datasets: [
      {
        label: "Pareto Front Candidates",
        data: (pareto_front || []).map((pt) => ({
          x: pt.total_fuel_cost,
          y: pt.total_co2_kg,
        })),
        backgroundColor: "rgba(56, 189, 248, 0.85)",
        pointRadius: 5,
      },
      {
        label: "Selected QPSO Best",
        data: [{ x: qpso.total_fuel_cost, y: qpso.total_co2_kg }],
        backgroundColor: "rgba(16, 185, 129, 1)",
        pointRadius: 8,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { labels: { color: "#cbd5e1", font: { size: 11 } } },
    },
    scales: {
      x: { ticks: { color: "#94a3b8" }, grid: { color: "rgba(51, 65, 85, 0.35)" } },
      y: { ticks: { color: "#94a3b8" }, grid: { color: "rgba(51, 65, 85, 0.35)" } },
    },
  };

  return (
    <div className="space-y-5 rounded-2xl border border-indigo-950/80 bg-[#0b1224]/90 p-5 shadow-2xl backdrop-blur">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-white">Baseline vs. QPSO Comparison</h2>
          <p className="text-xs text-slate-400">
            Run #{run_id} • Fitness {qpso.fitness_score} vs {baseline.fitness_score}
          </p>
        </div>
        <a
          href={api.getRunCsvUrl(run_id)}
          download={`q_fleet_run_${run_id}.csv`}
          className="rounded-lg border border-emerald-700/70 bg-emerald-950/50 px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-900/60"
        >
          Export CSV
        </a>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="h-56 rounded-xl border border-indigo-950/90 bg-[#060913]/80 p-3">
          <Bar data={barData} options={chartOptions} />
        </div>
        <div className="h-56 rounded-xl border border-indigo-950/90 bg-[#060913]/80 p-3">
          <Scatter
            data={paretoData}
            options={{
              ...chartOptions,
              scales: {
                x: {
                  ...chartOptions.scales.x,
                  title: { display: true, text: "Fuel Cost ($)", color: "#94a3b8" },
                },
                y: {
                  ...chartOptions.scales.y,
                  title: { display: true, text: "CO₂ (kg)", color: "#94a3b8" },
                },
              },
            }}
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-indigo-950/90 bg-[#060913]/70">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#111a33] text-slate-300">
            <tr>
              <th className="p-2.5">Method</th>
              <th className="p-2.5">Vehicle</th>
              <th className="p-2.5">Stop Sequence</th>
              <th className="p-2.5">Dist (km)</th>
              <th className="p-2.5">Fuel (L)</th>
              <th className="p-2.5">Cost ($)</th>
              <th className="p-2.5">CO₂ (kg)</th>
              <th className="p-2.5">Late</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-indigo-950/70">
            {[
              { label: "QPSO", routes: qpso.routes, cls: "bg-emerald-500/15 text-emerald-300" },
              { label: "Baseline", routes: baseline.routes, cls: "bg-slate-700/50 text-slate-300" },
            ].flatMap((group) =>
              group.routes.map((r) => (
                <tr key={`${group.label}-${r.vehicle_id}`} className="transition hover:bg-indigo-950/35">
                  <td className="p-2.5">
                    <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${group.cls}`}>
                      {group.label}
                    </span>
                  </td>
                  <td className="p-2.5 font-medium text-white">{r.vehicle_name}</td>
                  <td className="p-2.5 text-slate-300">
                    {r.order_sequence.length ? r.order_sequence.map((id) => `#${id}`).join(" → ") : "Idle"}
                  </td>
                  <td className="p-2.5 font-mono text-[11px] text-slate-300">{r.total_distance_km}</td>
                  <td className="p-2.5 font-mono text-[11px] text-slate-300">{r.total_fuel_liters}</td>
                  <td className="p-2.5 font-mono text-[11px] text-slate-300">${r.fuel_cost}</td>
                  <td className="p-2.5 font-mono text-[11px] text-slate-300">{r.co2_kg}</td>
                  <td className="p-2.5 font-mono text-[11px] text-slate-300">{r.late_orders}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
