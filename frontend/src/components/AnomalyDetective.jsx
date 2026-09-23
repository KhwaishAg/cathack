import { useState } from "react";
import { checkAnomaly, submitAnomalyFeedback } from "../api/client";
import { Search, MessageSquareText } from "lucide-react";

/**
 * Anomaly Detective Mode (P1 #18) + Human-in-the-loop feedback (FR-09a).
 * Deliberately reveals the EVIDENCE (normal vs. observed deltas) before any
 * verdict, then lets the operator explain a flagged anomaly once so it
 * doesn't re-fire for the same operator/task/weather context again.
 */
export default function AnomalyDetective({ operatorId, task }) {
  const [observedIdle, setObservedIdle] = useState(45);
  const [observedCycles, setObservedCycles] = useState(6);
  const [result, setResult] = useState(null);
  const [reason, setReason] = useState("");
  const [submitted, setSubmitted] = useState(false);

  if (!task) return null;

  const runCheck = async () => {
    setSubmitted(false);
    const data = await checkAnomaly({
      operator_id: operatorId,
      task_type: task.task_type,
      weather: task.weather,
      observed_idle: Number(observedIdle),
      observed_cycles: Number(observedCycles),
    });
    setResult(data);
  };

  const explainAnomaly = async () => {
    if (!reason.trim()) return;
    await submitAnomalyFeedback({
      operator_id: operatorId,
      task_type: task.task_type,
      condition_key: `weather=${task.weather}`,
      reason,
    });
    setSubmitted(true);
    setReason("");
  };

  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-4">
      <div className="flex items-center gap-2 mb-3">
        <Search className="h-4 w-4 text-amber-400" />
        <h3 className="text-sm font-semibold text-white">Anomaly Detective</h3>
      </div>

      <div className="flex gap-3 mb-3">
        <label className="flex-1 text-xs text-gray-400">
          Observed idle (min)
          <input
            type="number"
            value={observedIdle}
            onChange={(e) => setObservedIdle(e.target.value)}
            className="mt-1 w-full rounded bg-black/30 border border-white/10 px-2 py-1 text-sm text-white"
          />
        </label>
        <label className="flex-1 text-xs text-gray-400">
          Observed load cycles
          <input
            type="number"
            value={observedCycles}
            onChange={(e) => setObservedCycles(e.target.value)}
            className="mt-1 w-full rounded bg-black/30 border border-white/10 px-2 py-1 text-sm text-white"
          />
        </label>
      </div>

      <button
        onClick={runCheck}
        className="text-xs font-medium bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 rounded px-3 py-1.5"
      >
        Check evidence
      </button>

      {result && (
        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded bg-black/30 p-2">
              <div className="text-gray-500">Normal idle</div>
              <div className="text-gray-200">{result.evidence.normal_idle_min} min</div>
            </div>
            <div className="rounded bg-black/30 p-2">
              <div className="text-gray-500">Observed idle</div>
              <div className="text-gray-200">{result.evidence.observed_idle_min} min</div>
            </div>
            <div className="rounded bg-black/30 p-2">
              <div className="text-gray-500">Delta</div>
              <div className="text-gray-200">{result.evidence.delta_min} min</div>
            </div>
            <div className="rounded bg-black/30 p-2">
              <div className="text-gray-500">Weather bucket</div>
              <div className="text-gray-200">{result.evidence.weather_bucket}</div>
            </div>
          </div>

          <div
            className={`text-sm font-medium rounded px-3 py-2 ${
              result.is_unusual
                ? "bg-red-500/10 text-red-400"
                : "bg-emerald-500/10 text-emerald-400"
            }`}
          >
            {result.suppressed
              ? result.reason
              : result.is_unusual
              ? `Flagged as unusual (z = ${result.z_score})`
              : "Within normal range for this context."}
          </div>

          {result.is_unusual && !result.suppressed && !submitted && (
            <div className="flex items-center gap-2">
              <MessageSquareText className="h-4 w-4 text-gray-400 shrink-0" />
              <input
                type="text"
                placeholder="Explain this once (e.g. hydraulic line jam)…"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="flex-1 rounded bg-black/30 border border-white/10 px-2 py-1 text-sm text-white"
              />
              <button
                onClick={explainAnomaly}
                className="text-xs font-medium bg-white/10 hover:bg-white/20 text-white rounded px-3 py-1.5"
              >
                Save
              </button>
            </div>
          )}

          {submitted && (
            <div className="text-xs text-gray-400">
              Saved — this pattern won't be re-flagged for this operator/task/weather again.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
