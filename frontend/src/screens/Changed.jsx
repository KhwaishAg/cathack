import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Eyebrow, Grid, BarCompare, EmptyState } from "../design/primitives";
import { checkAnomaly, submitAnomalyFeedback, getLatestTelemetry } from "../api/client";
import { useEffect } from "react";

/**
 * Screen 04 — "Something changed" (Anomaly Detective, P1 #18 + human-in-the-
 * loop feedback FR-09a). Wired to the real per-operator/task/weather baseline
 * check, not the design reference's hardcoded 12 vs 19 min numbers. Keeps the
 * feedback-submission flow from the old AnomalyDetective.jsx (not present in
 * the visual reference at all) since it's a real, working feature.
 */
export default function Changed({ dashboard, operatorId }) {
  const task = dashboard?.current_task;
  const [tel, setTel] = useState(null);
  const [result, setResult] = useState(null);
  const [checking, setChecking] = useState(false);
  const [reason, setReason] = useState("");
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!task?.task_id) return;
    getLatestTelemetry(task.task_id).then(setTel).catch(() => setTel(null));
  }, [task?.task_id]);

  const runCheck = async () => {
    if (!task || !tel) return;
    setChecking(true);
    try {
      const r = await checkAnomaly({
        operator_id: operatorId,
        task_type: task.task_type,
        weather: task.weather,
        observed_idle: tel.idling_time_min,
        observed_cycles: tel.load_cycles,
      });
      setResult(r);
    } finally {
      setChecking(false);
    }
  };

  const handleFeedback = async () => {
    if (!task || !reason.trim()) return;
    await submitAnomalyFeedback({
      operator_id: operatorId,
      task_type: task.task_type,
      weather: task.weather,
      reason: reason.trim(),
    });
    setSubmitted(true);
  };

  if (!task) {
    return (
      <div className="space-y-8">
        <div>
          <Eyebrow tone="red">ANOMALY DETECTIVE / 04</Eyebrow>
          <h1 className="mt-3 text-5xl font-light">Something changed.</h1>
        </div>
        <EmptyState>No active task to check right now.</EmptyState>
      </div>
    );
  }

  const ev = result?.evidence;

  return (
    <div className="space-y-8">
      <div>
        <Eyebrow tone="red">ANOMALY DETECTIVE / 04</Eyebrow>
        <h1 className="mt-3 text-5xl font-light">Something changed.</h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-white/45">
          Real evidence, computed against your own baseline for this task type and weather — not just an alert.
        </p>
      </div>

      {!result && (
        <button
          onClick={runCheck}
          disabled={checking || !tel}
          className="rounded-lg bg-[#fbbf24]/20 px-5 py-3 text-xs font-medium tracking-[.15em] text-[#fbbf24] hover:bg-[#fbbf24]/30 disabled:opacity-50"
        >
          {checking ? "CHECKING…" : "CHECK CURRENT TASK FOR ANOMALIES"}
        </button>
      )}

      {result && (
        <>
          <Grid className="p-8">
            <div className="relative z-10 grid gap-10 lg:grid-cols-[1fr_250px]">
              <div>
                <div className="mb-8 flex items-center justify-between text-[9px] tracking-[.22em] text-white/35">
                  <span>NORMAL PATTERN</span>
                  <span>CURRENT PATTERN</span>
                </div>
                {ev?.note ? (
                  <p className="text-sm text-white/40">{ev.note}</p>
                ) : (
                  <div className="space-y-7">
                    <BarCompare
                      label="IDLE TIME"
                      baseline={`${ev?.normal_idle_min ?? "—"} min`}
                      current={`${ev?.observed_idle_min ?? "—"} min`}
                      width={ev && ev.observed_idle_min > ev.normal_idle_min ? "82%" : "50%"}
                    />
                    <BarCompare
                      label="LOAD CYCLES"
                      baseline="baseline"
                      current={`delta ${ev?.load_cycles_delta ?? "—"}`}
                      width="60%"
                    />
                  </div>
                )}
              </div>
              <div className={`border-l pl-6 ${result.is_unusual ? "border-red-300/30" : "border-emerald-300/30"}`}>
                <div className={`text-[9px] tracking-[.2em] ${result.is_unusual ? "text-red-300" : "text-emerald-300"}`}>
                  {result.is_unusual ? "MOST LIKELY CONTRIBUTOR" : "NO ANOMALY DETECTED"}
                </div>
                <div className="mt-5 text-2xl font-light">
                  {result.is_unusual ? "Increased\nidle time" : "Within normal\nrange"}
                </div>
                <div className="mt-6 text-[10px] leading-5 text-white/35">
                  z-score {result.z_score} against your baseline for this weather bucket ({ev?.weather_bucket}, n={ev?.sample_size}).
                </div>
              </div>
            </div>
          </Grid>

          {result.is_unusual && !submitted && (
            <div className="space-y-3">
              <label className="block text-[9px] tracking-[.2em] text-white/35">
                EXPLAIN THIS — SO IT DOESN'T FLAG AGAIN FOR THIS CONTEXT
              </label>
              <div className="flex gap-3">
                <input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Scheduled maintenance check delayed the cycle"
                  className="flex-1 rounded-lg border border-white/15 bg-white/[.03] px-4 py-2.5 text-sm text-white/80 outline-none focus:border-[#fbbf24]"
                />
                <button
                  onClick={handleFeedback}
                  disabled={!reason.trim()}
                  className="flex items-center gap-2 rounded-lg border border-[#fbbf24] bg-[#fbbf24]/10 px-4 py-2.5 text-xs tracking-[.1em] text-[#fbbf24] disabled:opacity-40"
                >
                  SUBMIT <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
          {submitted && (
            <p className="text-sm text-emerald-300">Noted — this won't flag again for this operator/task type/weather.</p>
          )}
        </>
      )}
    </div>
  );
}
