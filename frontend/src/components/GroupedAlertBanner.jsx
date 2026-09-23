import { useEffect, useState } from "react";
import { getGroupedAlerts } from "../api/client";
import { AlertTriangle } from "lucide-react";

/**
 * Alert Budget (P1 #17): instead of surfacing each deviating signal as its
 * own alert, shows the ONE grouped recommendation the backend computed from
 * correlated signals -- this is what stops a dashboard from turning into a
 * wall of noise during a real shift.
 */
export default function GroupedAlertBanner({ operatorId }) {
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!operatorId) return;
    let cancelled = false;
    getGroupedAlerts(operatorId)
      .then((d) => !cancelled && setData(d))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [operatorId]);

  if (!data?.grouped) return null;

  return (
    <div className="rounded-xl border border-orange-500/40 bg-orange-500/10 p-4">
      <div className="flex items-start gap-3">
        <AlertTriangle className="h-5 w-5 shrink-0 text-orange-400" />
        <div>
          <div className="font-semibold text-orange-300">{data.grouped.headline}</div>
          <div className="text-sm text-gray-300 mt-1">{data.grouped.likely_cause}</div>
          <div className="text-sm font-medium text-white mt-2">→ {data.grouped.action}</div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {data.grouped.grouped_signals.map((s) => (
              <span key={s} className="text-[10px] uppercase tracking-wide bg-black/30 text-orange-300 rounded px-1.5 py-0.5">
                {s.replace(/_/g, " ")}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
