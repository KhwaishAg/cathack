import { useEffect, useState } from "react";
import { getShadowExpert } from "../api/client";
import { Users } from "lucide-react";

/**
 * Shadow Expert (P2): puts the operator's current task ETA next to what the
 * model predicts an Expert would achieve under the identical conditions,
 * plus their real historical idle-time gap vs. expert peers on the same
 * task type -- a concrete "here's exactly what to close" instead of an
 * abstract skill score.
 */
export default function ShadowExpert({ operatorId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!operatorId) return;
    let cancelled = false;
    setError(false);
    getShadowExpert(operatorId)
      .then((d) => !cancelled && setData(d))
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [operatorId]);

  if (error || !data) return null;

  const isAlreadyExpert = data.operator_skill === "Expert";

  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-4">
      <div className="flex items-center gap-2 mb-3">
        <Users className="h-4 w-4 text-teal-400" />
        <h3 className="text-sm font-semibold text-white">Shadow Expert</h3>
      </div>

      {isAlreadyExpert ? (
        <div className="text-sm text-gray-400">You're already at Expert level on this task type.</div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 mb-3">
            <div className="rounded-lg bg-black/30 p-3">
              <div className="text-xs text-gray-400">Your predicted time</div>
              <div className="text-lg font-semibold text-white">{data.own_predicted_min} min</div>
            </div>
            <div className="rounded-lg bg-teal-500/10 p-3">
              <div className="text-xs text-teal-400">Expert predicted time</div>
              <div className="text-lg font-semibold text-teal-300">{data.expert_predicted_min} min</div>
            </div>
          </div>

          {data.gap_min > 0 && (
            <div className="text-sm text-amber-400 mb-3">
              {data.gap_min} min slower than an Expert on this exact {data.task_type} / {data.weather} task.
            </div>
          )}

          {data.idle_gap_min != null && data.idle_gap_min > 0 && (
            <div className="text-xs text-gray-400 bg-black/20 rounded px-3 py-2">
              Your average idle time on {data.task_type} tasks ({data.own_avg_idle_min} min) is{" "}
              <span className="text-gray-200">{data.idle_gap_min} min higher</span> than Expert operators'
              average ({data.expert_avg_idle_min} min) — this is the biggest lever you control.
            </div>
          )}
        </>
      )}
    </div>
  );
}
