import { useState } from "react";
import { ArrowRight, Plus } from "lucide-react";
import { Eyebrow, MachineLine } from "../design/primitives";
import { startTask, startNewTask } from "../api/client";

const TASK_TYPES = ["Earth Excavation", "Trenching", "Material Loading", "Grading", "Demolition"];
const WEATHERS = ["Sunny", "Rainy", "Cloudy", "Windy"];

/**
 * Screen 01 — Operator arrival. Real data: operator name, assigned machine,
 * current/next task from the dashboard. "BEGIN SHIFT" actually calls the
 * real start-task endpoint (P0 task lifecycle) instead of just navigating.
 *
 * When NOTHING is assigned, the app previously had no way to proceed at all
 * -- a real operator picking up ad-hoc work needs to be able to start a task
 * themselves rather than only ever waiting for one to already exist. This
 * adds a real task-type + weather picker that calls a real endpoint (which
 * runs the same ETA model every other task uses), instead of the app
 * silently assuming a task is always pre-seeded.
 */
export default function Arrival({ dashboard, operatorId, onNavigate, onRefresh }) {
  const operator = dashboard?.operator;
  const machine = dashboard?.machine;
  const task = dashboard?.current_task;
  const [picking, setPicking] = useState(false);
  const [taskType, setTaskType] = useState(TASK_TYPES[0]);
  const [weather, setWeather] = useState(WEATHERS[0]);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState(null);

  const firstName = operator?.name?.split(" ")[0] || operator?.name || "Operator";

  const handleBeginShift = async () => {
    if (task?.status === "Not Started") {
      await startTask(task.task_id);
      onRefresh?.();
    }
    onNavigate("cockpit");
  };

  const handleStartNew = async () => {
    setStarting(true);
    setError(null);
    try {
      await startNewTask(operatorId, taskType, weather);
      onRefresh?.();
      onNavigate("cockpit");
    } catch (e) {
      setError(e?.response?.data?.detail || "Couldn't start that task.");
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-150px)] items-center">
      <div className="grid w-full gap-10 lg:grid-cols-[1fr_420px] lg:items-center">
        <div>
          <Eyebrow>OPERATOR ARRIVAL / 01</Eyebrow>
          <h1 className="mt-5 text-6xl font-light tracking-[-.06em] sm:text-8xl">
            GOOD SHIFT,<br /><span className="text-white/30">{firstName.toUpperCase()}</span>
          </h1>
          <div className="mt-10 flex flex-wrap gap-8 text-[10px] tracking-[.18em] text-white/40">
            <span>MACHINE <b className="ml-3 text-white">{machine?.machine_id || "—"}</b></span>
            <span>TASK <b className="ml-3 text-white">{task?.task_type || "No active task"}</b></span>
          </div>

          {task ? (
            <button
              onClick={handleBeginShift}
              className="mt-12 flex items-center gap-4 border-b border-[#fbbf24] pb-3 text-sm tracking-[.22em] text-[#fbbf24]"
            >
              {task?.status === "Not Started" ? "BEGIN SHIFT" : "GO TO COCKPIT"} <ArrowRight className="h-5 w-5" />
            </button>
          ) : !picking ? (
            <button
              onClick={() => setPicking(true)}
              className="mt-12 flex items-center gap-3 border border-[#fbbf24]/50 px-5 py-3 text-sm tracking-[.15em] text-[#fbbf24] hover:bg-[#fbbf24]/10"
            >
              <Plus className="h-4 w-4" /> START A TASK
            </button>
          ) : (
            <div className="mt-10 max-w-sm space-y-4 border border-white/10 p-6">
              <div className="text-[9px] tracking-[.2em] text-white/35">NOTHING ASSIGNED — PICK UP WORK YOURSELF</div>
              <div>
                <label className="block text-[9px] tracking-[.15em] text-white/35 mb-2">TASK TYPE</label>
                <select
                  value={taskType}
                  onChange={(e) => setTaskType(e.target.value)}
                  className="w-full bg-white/[.04] border border-white/15 rounded px-3 py-2 text-sm text-white/85"
                >
                  {TASK_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[9px] tracking-[.15em] text-white/35 mb-2">CONDITIONS</label>
                <select
                  value={weather}
                  onChange={(e) => setWeather(e.target.value)}
                  className="w-full bg-white/[.04] border border-white/15 rounded px-3 py-2 text-sm text-white/85"
                >
                  {WEATHERS.map((w) => <option key={w} value={w}>{w}</option>)}
                </select>
              </div>
              {error && <div className="text-[11px] text-red-300">{error}</div>}
              <button
                onClick={handleStartNew}
                disabled={starting}
                className="flex w-full items-center justify-center gap-3 bg-[#fbbf24] text-black text-sm tracking-[.15em] py-2.5 rounded disabled:opacity-50"
              >
                {starting ? "STARTING…" : "START THIS TASK"} <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
        <MachineLine machineId={machine?.machine_id || "EXC001"} />
      </div>
    </div>
  );
}
