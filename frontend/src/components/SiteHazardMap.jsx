import { useEffect, useState } from "react";
import { getHazardMap } from "../api/client";
import { Map, Truck } from "lucide-react";

const RISK_STYLES = {
  LOW: "border-emerald-500/30 bg-emerald-500/5",
  MEDIUM: "border-amber-500/40 bg-amber-500/10",
  HIGH: "border-red-500/50 bg-red-500/15",
};

const RISK_TEXT = {
  LOW: "text-emerald-400",
  MEDIUM: "text-amber-400",
  HIGH: "text-red-400",
};

/**
 * Site Hazard Map (P2): the official schema has no GPS field for machines,
 * so this shows fixed, clearly-labeled work zones rather than fabricated
 * coordinates -- but each zone's risk level is genuinely computed from real
 * telemetry safety-alert rates, not a mocked score.
 */
export default function SiteHazardMap() {
  const [data, setData] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = () => getHazardMap().then((d) => !cancelled && setData(d)).catch(() => {});
    load();
    const interval = setInterval(load, 6000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  if (!data) return null;

  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-4">
      <div className="flex items-center gap-2 mb-3">
        <Map className="h-4 w-4 text-indigo-400" />
        <h3 className="text-sm font-semibold text-white">Site Hazard Map</h3>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {data.zones.map((z) => (
          <div key={z.zone} className={`rounded-lg border p-3 ${RISK_STYLES[z.risk]}`}>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-medium text-gray-200">{z.zone}</span>
              <span className={`text-[10px] font-semibold uppercase ${RISK_TEXT[z.risk]}`}>{z.risk}</span>
            </div>
            {z.machines.map((m) => (
              <div key={m.machine_id} className="flex items-center gap-1.5 text-[11px] text-gray-400">
                <Truck className="h-3 w-3" />
                {m.machine_type} ({m.machine_id}) — {m.alert_count} alert{m.alert_count === 1 ? "" : "s"} / {m.task_count} tasks
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="text-[10px] text-gray-500 mt-3">
        Zones are fixed site-layout assignments; risk is computed live from telemetry safety-alert rates.
      </div>
    </div>
  );
}
