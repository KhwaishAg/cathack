import { useState } from "react";
import { CheckCircle2, Circle } from "lucide-react";
import { Eyebrow, Grid, EmptyState } from "../design/primitives";
import { completeTraining } from "../api/client";

/**
 * Screen 09 — Micro-training. The design reference showed ONE hardcoded
 * scenario (idle management, A/B choice) with no connection to real data.
 * Rebuilt to browse the REAL targeted training list (ranked by the
 * operator's actual incidents/idle pattern, not just skill level -- the P1
 * #16 fix), and previously this list was thin (5 modules, no way to mark
 * one done). Expanded backend content to 20 modules across all 5 task
 * types plus safety/efficiency/weather/machine-care categories, added a
 * real "why recommended" reason per module, and wired mark-complete to the
 * TrainingProgress table that existed but was never read or written.
 */
export default function Training({ training, operatorId, onRefresh }) {
  const [selectedId, setSelectedId] = useState(null);
  const [completing, setCompleting] = useState(null);
  const selected = training?.find((m) => m.training_id === selectedId) || training?.[0];

  if (!training || training.length === 0) {
    return (
      <div className="space-y-8">
        <div>
          <Eyebrow>MICRO-TRAINING / 09</Eyebrow>
          <h1 className="mt-3 text-5xl font-light">One small shift<br /><span className="text-white/35">at a time.</span></h1>
        </div>
        <EmptyState>No training modules available right now.</EmptyState>
      </div>
    );
  }

  const steps = selected?.content?.split("\n").filter(Boolean) || [];
  const completedCount = training.filter((m) => m.status === "Completed").length;

  const handleComplete = async (trainingId) => {
    setCompleting(trainingId);
    try {
      await completeTraining(trainingId, operatorId);
      onRefresh?.();
    } finally {
      setCompleting(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Eyebrow>MICRO-TRAINING / 09</Eyebrow>
          <h1 className="mt-3 text-5xl font-light">One small shift<br /><span className="text-white/35">at a time.</span></h1>
          <p className="mt-3 text-sm text-white/40">Ranked by what's actually shown up in your own recent tasks — not a generic list.</p>
        </div>
        <div className="text-[10px] tracking-[.15em] text-white/35">
          {completedCount} / {training.length} COMPLETED
        </div>
      </div>

      <Grid className="p-8">
        <div className="relative z-10 grid gap-10 lg:grid-cols-[1fr_340px]">
          <div>
            <div className="flex items-center justify-between">
              <div className="text-[9px] tracking-[.2em] text-[#fbbf24]">
                {training[0]?.training_id === selected?.training_id ? "TOP PRIORITY FOR YOU" : "SELECTED MODULE"}
              </div>
              {selected?.status === "Completed" ? (
                <span className="flex items-center gap-1.5 text-[9px] tracking-[.15em] text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" /> COMPLETED
                </span>
              ) : (
                <button
                  onClick={() => handleComplete(selected.training_id)}
                  disabled={completing === selected?.training_id}
                  className="flex items-center gap-1.5 rounded border border-[#fbbf24]/40 px-3 py-1.5 text-[9px] tracking-[.15em] text-[#fbbf24] hover:bg-[#fbbf24]/10 disabled:opacity-40"
                >
                  <Circle className="h-3.5 w-3.5" /> {completing === selected?.training_id ? "SAVING…" : "MARK COMPLETE"}
                </button>
              )}
            </div>
            <div className="mt-5 text-3xl font-light">{selected?.title}</div>
            <div className="mt-3 flex flex-wrap gap-3 text-[10px] tracking-[.1em]">
              {selected?.task_type && (
                <span className="text-white/35">TASK TYPE · {selected.task_type.toUpperCase()}</span>
              )}
              {selected?.skill_level && (
                <span className="text-white/35">LEVEL · {selected.skill_level.toUpperCase()}</span>
              )}
              <span className="text-white/35">{selected?.duration_min} MIN</span>
            </div>
            {selected?.why_recommended && (
              <div className="mt-4 border-l-2 border-[#fbbf24]/50 pl-3 text-[11px] text-white/50">
                Why this is ranked here: {selected.why_recommended}
              </div>
            )}
            <div className="mt-10 space-y-4">
              {steps.map((step, i) => (
                <div key={i} className="flex items-start gap-3 text-sm leading-6 text-white/55">
                  <span className="mt-0.5 text-[10px] text-[#fbbf24]">{String(i + 1).padStart(2, "0")}</span>
                  <span>{step.replace(/^Step \d+:\s*/, "")}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="border-l border-white/10 pl-6">
            <div className="text-[9px] tracking-[.2em] text-white/35">ALL RECOMMENDED MODULES ({training.length})</div>
            <div className="mt-5 max-h-[520px] space-y-2 overflow-y-auto pr-1">
              {training.map((m) => (
                <button
                  key={m.training_id}
                  onClick={() => setSelectedId(m.training_id)}
                  className={`w-full border p-3 text-left text-[11px] leading-5 transition ${
                    (selected?.training_id === m.training_id)
                      ? "border-[#fbbf24] bg-[#fbbf24]/10 text-white"
                      : "border-white/10 text-white/45 hover:border-white/30"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span>{m.title}</span>
                    {m.status === "Completed" && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />}
                  </div>
                  <span className="mt-1 block text-[9px] text-white/30">
                    {m.duration_min} min{m.task_type ? ` · ${m.task_type}` : ""}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </Grid>
    </div>
  );
}
