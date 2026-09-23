import { useEffect, useState } from "react";
import { Activity } from "lucide-react";
import { Eyebrow, Grid, CycleFlow, Signal, EmptyState } from "../design/primitives";
import { getLatestTelemetry } from "../api/client";

/**
 * Screen 03 — Live machine state. Wired to the real latest-telemetry reading
 * for the current task (idle time, load cycles, fuel, engine hours) via the
 * new read-only endpoint. FLAGGED GAP: the official schema has no "speed" or
 * discrete "cycle stage" field, so the cycle-flow stepper and speed/engine-load
 * readouts from the design reference are left as clearly-labeled placeholders
 * rather than fabricated real-looking numbers -- per instruction to flag
 * incomplete pieces rather than fake them.
 */
export default function Live({ dashboard }) {
  const task = dashboard?.current_task;
  const [tel, setTel] = useState(null);

  useEffect(() => {
    if (!task?.task_id) {
      setTel(null);
      return;
    }
    let cancelled = false;
    getLatestTelemetry(task.task_id)
      .then((d) => !cancelled && setTel(d))
      .catch(() => !cancelled && setTel(null));
    return () => {
      cancelled = true;
    };
  }, [task?.task_id]);

  if (!task) {
    return (
      <div className="space-y-8">
        <div>
          <Eyebrow>LIVE MACHINE STATE / 03</Eyebrow>
          <h1 className="mt-3 text-5xl font-light">Machine heartbeat.</h1>
        </div>
        <EmptyState>No active task right now.</EmptyState>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <Eyebrow>LIVE MACHINE STATE / 03</Eyebrow>
        <h1 className="mt-3 text-5xl font-light">Machine heartbeat.</h1>
        <p className="mt-4 max-w-xl text-sm leading-7 text-white/45">
          Live telemetry for {dashboard?.machine?.machine_id || "your machine"} on task {task.task_id}.
        </p>
      </div>
      <Grid className="p-8">
        <div className="relative z-10">
          <div className="flex items-center justify-between">
            <span className="text-[9px] tracking-[.2em] text-white/35">TASK {task.task_id}</span>
            <span className="flex items-center gap-2 text-[9px] tracking-[.2em] text-[#fbbf24]">
              <Activity className="h-3 w-3" /> LIVE
            </span>
          </div>
          {/* Cycle stage isn't in the official schema -- shown as a generic
              in-progress indicator rather than fabricated per-step state. */}
          <CycleFlow steps={["TASK IN PROGRESS"]} active={0} />
          <div className="grid gap-6 border-t border-white/10 pt-6 sm:grid-cols-3">
            <Signal label="IDLE TIME" value={tel ? `${tel.idling_time_min} min` : "—"} />
            <Signal label="LOAD CYCLES" value={tel ? String(tel.load_cycles) : "—"} />
            <Signal
              label="SEATBELT"
              value={tel ? tel.seatbelt_status : "—"}
              color={tel?.seatbelt_status === "Unfastened" ? "#f87171" : "#34d399"}
            />
          </div>
        </div>
      </Grid>
      <div className="grid gap-4 sm:grid-cols-3">
        <Signal label="ENGINE HOURS" value={tel ? `${tel.engine_hours}` : "—"} note="Cumulative odometer" />
        <Signal label="FUEL USED" value={tel ? `${tel.fuel_used_l} L` : "—"} note="This task" />
        <Signal
          label="SAFETY ALERT"
          value={tel ? tel.safety_alert_triggered : "—"}
          color={tel?.safety_alert_triggered === "Yes" ? "#f87171" : "#fbbf24"}
        />
      </div>
      <p className="text-[10px] tracking-[.1em] text-white/25">
        NOTE: speed and per-cycle stage aren't in the official telemetry schema — not shown here rather than fabricated.
      </p>
    </div>
  );
}
