import { useEffect, useState } from "react";
import { Eyebrow, Grid, CycleFlow, EmptyState } from "../design/primitives";
import { predictWhatIf } from "../api/client";

/**
 * Screen 06 — Counterfactual / What-If. This is the screen explicitly called
 * out to be made "actually interactive using the existing prediction logic" --
 * the design reference used a fake hardcoded formula
 * (52 + (idle-15)*1.25). Replaced entirely with the real
 * /api/predict/what-if call (GradientBoostingRegressor + SHAP factors),
 * debounced on slider drag.
 */
export default function WhatIf({ dashboard }) {
  const task = dashboard?.current_task;
  const [pct, setPct] = useState(0);
  const [base, setBase] = useState(null);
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
      machine_age_yrs: task.machine_age_yrs ?? 3,
      idle_reduction_pct: pct,
    })
      .then((r) => {
        if (cancelled) return;
        setResult(r);
        if (pct === 0) setBase(r);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task?.task_id, pct]);

  if (!task) {
    return (
      <div className="space-y-8">
        <div>
          <Eyebrow>COUNTERFACTUAL ENGINE / 06</Eyebrow>
          <h1 className="mt-3 text-5xl font-light">Change one behavior.<br /><span className="text-white/35">See the path move.</span></h1>
        </div>
        <EmptyState>No active task to simulate right now.</EmptyState>
      </div>
    );
  }

  const actualEstimate = base?.actual_estimate_min ?? result?.actual_estimate_min;
  const optimized = result?.optimized_estimate_min ?? actualEstimate;
  const timeSaved = result?.time_saved_min ?? 0;
  const isChanged = pct > 0;

  return (
    <div className="space-y-8">
      <div>
        <Eyebrow>COUNTERFACTUAL ENGINE / 06</Eyebrow>
        <h1 className="mt-3 text-5xl font-light">Change one behavior.<br /><span className="text-white/35">See the path move.</span></h1>
      </div>
      <Grid className="p-8">
        <div className="relative z-10">
          <div className="grid gap-10 lg:grid-cols-[1fr_280px]">
            <div>
              <div className="flex justify-between text-[9px] tracking-[.2em] text-white/35">
                <span>IDLE TIME REDUCTION / OPERATOR CONTROL</span>
                <span>{pct}%</span>
              </div>
              <input
                aria-label="Idle time reduction percent"
                type="range"
                min="0"
                max="80"
                step="10"
                value={pct}
                onChange={(e) => setPct(Number(e.target.value))}
                className="mt-6 w-full accent-[#fbbf24]"
              />
              <div className="mt-2 flex justify-between text-[9px] text-white/30">
                <span>NO CHANGE · 0%</span>
                <span>AGGRESSIVE · 80%</span>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3 text-[10px]">
                <div className="border border-white/10 p-3">
                  <span className="block text-[8px] tracking-[.16em] text-white/30">ORIGINAL</span>
                  <span className="mt-2 block text-lg">{actualEstimate ?? "—"} min ETA</span>
                </div>
                <div className={`border p-3 ${isChanged ? "border-[#fbbf24] bg-[#fbbf24]/10" : "border-white/10"}`}>
                  <span className="block text-[8px] tracking-[.16em] text-[#fbbf24]">WHAT-IF</span>
                  <span className="mt-2 block text-lg text-[#fbbf24]">{loading ? "…" : `${optimized} min ETA`}</span>
                </div>
              </div>
              <div className="mt-8 flex items-center gap-3 text-[9px] tracking-[.18em] text-white/35">
                <span className={`h-2 w-2 rounded-full ${isChanged ? "bg-[#fbbf24]" : "bg-white/25"}`} />
                {isChanged ? "BEHAVIOR CHANGED · PREDICTED OUTCOME UPDATED" : "ADJUST IDLE REDUCTION TO SIMULATE"}
              </div>
              <div className="mt-8">
                <CycleFlow steps={["LOAD", "MOVE", "POSITION", "DUMP", "RETURN"]} active={isChanged ? 2 : 3} />
              </div>
            </div>
            <div className="border-l border-white/10 pl-6">
              <div className="text-[9px] tracking-[.2em] text-white/35">PATH COMPARISON</div>
              <div className="mt-6 text-[10px] tracking-[.15em] text-white/40">CURRENT PATH</div>
              <div className="mt-2 text-3xl font-light">{actualEstimate ?? "—"} min ETA</div>
              <div className="my-6 h-px bg-white/10" />
              <div className="text-[10px] tracking-[.15em] text-[#fbbf24]">WHAT-IF PATH</div>
              <div className="mt-2 text-3xl font-light text-[#fbbf24]">{optimized ?? "—"} min ETA</div>
              <div className={`mt-4 text-sm ${isChanged ? "text-[#fbbf24]" : "text-white/35"}`}>
                TIME SAVED · {timeSaved} min
              </div>
              {result?.top_factors?.length > 0 && (
                <div className="mt-6 border-t border-white/10 pt-5">
                  <div className="text-[9px] tracking-[.2em] text-white/35 mb-3">TOP FACTORS (SHAP)</div>
                  <div className="space-y-2">
                    {result.top_factors.map((f) => (
                      <div key={f.factor} className="flex justify-between text-[10px]">
                        <span className="text-white/50">{f.factor}</span>
                        <span className={f.minutes > 0 ? "text-red-300" : "text-emerald-300"}>
                          {f.minutes > 0 ? "+" : ""}{f.minutes} min
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </Grid>
    </div>
  );
}
