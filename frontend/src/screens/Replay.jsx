import { useState } from "react";
import { Pause, Play } from "lucide-react";
import { Eyebrow, Grid } from "../design/primitives";

/**
 * Screen 05 — Decision Replay. FLAGGED AS PLACEHOLDER per explicit
 * instruction: no backend exists yet for cycle-by-cycle decision history
 * (would need a new endpoint replaying a task's telemetry readings as a
 * timeline). Frontend built to match the design visually; wire to real
 * per-task telemetry readings (already collected, just not exposed this
 * way) once that backend piece is built.
 */
export default function Replay({ dashboard }) {
  const [playing, setPlaying] = useState(false);
  const task = dashboard?.current_task;

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <Eyebrow>DECISION REPLAY / 05</Eyebrow>
          <h1 className="mt-3 text-5xl font-light">{task ? `${task.task_id} replay.` : "No task to replay."}</h1>
          <p className="mt-4 text-sm text-white/45">Review the moment that shaped the outcome.</p>
        </div>
        <span className="rounded-full border border-amber-400/40 bg-amber-500/10 px-3 py-1 text-[9px] tracking-[.15em] text-amber-300">
          NOT YET WIRED — PLACEHOLDER DATA
        </span>
      </div>
      <Grid className="p-8">
        <div className="relative z-10 grid gap-10 lg:grid-cols-[1fr_280px]">
          <div>
            <div className="space-y-0">
              {["START", "LOAD", "MOVE", "IDLE", "POSITION", "DUMP", "RETURN"].map((step, i) => (
                <div key={step} className="flex items-center gap-5 border-b border-white/[.07] py-3">
                  <span className={`h-3 w-3 rounded-full ${step === "IDLE" ? "bg-[#fbbf24] shadow-[0_0_15px_#fbbf24]" : "border border-white/30"}`} />
                  <span className="w-20 text-[10px] tracking-[.18em] text-white/45">{step}</span>
                  <span className="text-xs text-white/30">{i === 3 ? "00:19" : i === 0 ? "00:00" : `00:${String(i * 9).padStart(2, "0")}`}</span>
                  {step === "IDLE" && <span className="ml-auto text-[9px] tracking-[.15em] text-[#fbbf24]">DECISION POINT</span>}
                </div>
              ))}
            </div>
          </div>
          <div className="border-l border-white/10 pl-6">
            <div className="text-[9px] tracking-[.2em] text-[#fbbf24]">WHAT HAPPENED</div>
            <p className="mt-4 text-lg font-light">Idle time extended before the next move.</p>
            <div className="mt-7 text-[9px] tracking-[.2em] text-white/35">WHY IT MATTERED</div>
            <p className="mt-3 text-sm leading-6 text-white/45">The cycle duration increased and pushed the task ETA beyond expected performance.</p>
          </div>
        </div>
      </Grid>
      <button onClick={() => setPlaying(!playing)} className="flex items-center gap-3 text-[10px] tracking-[.2em] text-[#fbbf24]">
        {playing ? "PAUSE REPLAY" : "PLAY REPLAY"} {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
      </button>
    </div>
  );
}
