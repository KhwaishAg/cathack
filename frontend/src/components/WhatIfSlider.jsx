import { useEffect, useState } from "react";
import { predictWhatIf } from "../api/client";
import { Sparkles } from "lucide-react";

/**
 * Counterfactual Mentor (FR-12a) / Interactive What-If Slider (P1 #12).
 * Lets the operator drag "idle time reduction" and see the ETA recompute
 * live, with the same explainable factor breakdown as the base prediction --
 * this is the single most demo-able "wow" feature discussed in the SRS.
 */
export default function WhatIfSlider({ task }) {
  const [pct, setPct] = useState(0);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!task) return;
    let cancelled = false;
    setLoading(true);
    predictWhatIf({
      task_type: task.task_type,
      weather: task.weather,
      operator_skill: task.operator_skill,
      machine_age_yrs: task.machine_age_yrs ?? 4.0,
      idle_reduction_pct: pct,
    })
      .then((data) => {
        if (!cancelled) setResult(data);
      })
      .catch(() => {})
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [task, pct]);

  if (!task) return null;

  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-4">
      <div className="flex items-center gap-2 mb-3">
        <Sparkles className="h-4 w-4 text-violet-400" />
        <h3 className="text-sm font-semibold text-white">What-If: Reduce Idle Time</h3>
      </div>

      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={pct}
        onChange={(e) => setPct(Number(e.target.value))}
        className="w-full accent-violet-500"
      />
      <div className="text-xs text-gray-400 mt-1">Idle time reduced by {pct}%</div>

      {result && (
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-lg bg-black/30 p-3">
            <div className="text-xs text-gray-400">Current estimate</div>
            <div className="text-lg font-semibold text-white">{result.actual_estimate_min} min</div>
          </div>
          <div className="rounded-lg bg-violet-500/10 p-3">
            <div className="text-xs text-violet-400">Optimized estimate</div>
            <div className="text-lg font-semibold text-violet-300">{result.optimized_estimate_min} min</div>
          </div>
        </div>
      )}

      {result && result.time_saved_min > 0 && (
        <div className="mt-2 text-sm text-emerald-400">
          Save ~{result.time_saved_min} min by cutting idle time this way.
        </div>
      )}

      {result?.top_factors?.length > 0 && (
        <div className="mt-3 space-y-1">
          {result.top_factors.map((f, i) => (
            <div key={i} className="text-xs text-gray-400 flex justify-between">
              <span>{f.factor}</span>
              <span className="text-gray-300">+{f.minutes} min</span>
            </div>
          ))}
        </div>
      )}

      {loading && <div className="text-xs text-gray-500 mt-2">Recalculating…</div>}
    </div>
  );
}
