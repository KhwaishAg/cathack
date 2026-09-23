import { useEffect, useState } from "react";
import { getHandover } from "../api/client";
import { ClipboardList, ChevronDown, ChevronUp } from "lucide-react";

/**
 * Next-Shift Handover Card (P1 #20): a computed summary of the operator's
 * recent shift for whoever takes the machine next -- tasks done, idle trend,
 * seatbelt flags, incidents. Collapsed by default so it doesn't compete with
 * the live dashboard; expand to review before a shift swap.
 */
export default function HandoverCard({ operatorId }) {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!operatorId) return;
    let cancelled = false;
    getHandover(operatorId)
      .then((d) => !cancelled && setData(d))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [operatorId]);

  if (!data) return null;

  return (
    <div className="rounded-xl border border-white/10 bg-white/5 overflow-hidden">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-4 py-3 text-left"
      >
        <div className="flex items-center gap-2">
          <ClipboardList className="h-4 w-4 text-cyan-400" />
          <span className="text-sm font-semibold text-white">Next-Shift Handover</span>
        </div>
        {open ? <ChevronUp className="h-4 w-4 text-gray-400" /> : <ChevronDown className="h-4 w-4 text-gray-400" />}
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-3 border-t border-white/10 pt-3">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div>
              <div className="text-lg font-semibold text-white">{data.tasks_completed}/{data.tasks_reviewed}</div>
              <div className="text-[11px] text-gray-500">tasks completed</div>
            </div>
            <div>
              <div className="text-lg font-semibold text-white">{data.avg_idle_time_min ?? "—"}</div>
              <div className="text-[11px] text-gray-500">avg idle (min)</div>
            </div>
            <div>
              <div className={`text-lg font-semibold ${data.seatbelt_flags > 0 ? "text-red-400" : "text-emerald-400"}`}>
                {data.seatbelt_flags}
              </div>
              <div className="text-[11px] text-gray-500">seatbelt flags</div>
            </div>
          </div>

          <div className="text-xs text-gray-300 bg-black/30 rounded px-3 py-2">{data.note}</div>

          {data.recent_incidents.length > 0 && (
            <div className="space-y-1.5">
              {data.recent_incidents.map((inc, i) => (
                <div key={i} className="text-xs flex justify-between bg-black/20 rounded px-2 py-1.5">
                  <span className="text-gray-300">{inc.type}</span>
                  <span className="text-gray-500">{inc.severity} · {inc.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
