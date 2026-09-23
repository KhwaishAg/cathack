import { useState } from "react";
import { ArrowRight, ShieldCheck, ShieldAlert, ShieldX, Zap, GitBranch, Check, MessageSquarePlus } from "lucide-react";
import { Eyebrow, Grid, Signal } from "../design/primitives";
import { startTask, completeTask, acknowledgeSafety, createNote } from "../api/client";

const ISSUE_CATEGORIES = ["Delay", "Mechanical", "Site condition", "Weather", "Other"];

const SAFETY_META = {
  GREEN: { Icon: ShieldCheck, color: "#34d399" },
  YELLOW: { Icon: ShieldAlert, color: "#fbbf24" },
  RED: { Icon: ShieldX, color: "#f87171" },
};

/**
 * Visual Safety Logic Map (P1 #15). The safety engine is deliberately
 * rule-based, not ML/LLM-driven, and returns the exact fired rule as a plain
 * string like "proximity_breach = True AND machine_operating = True ->
 * CRITICAL". This parses that string into a condition chain (each clause as
 * its own node, joined by AND, ending in the alert level) so the
 * determinism is shown visually instead of just asserted in a reason
 * sentence. Backend already computed rule_fired; this was previously
 * missing from the new UI entirely.
 */
function SafetyLogicMap({ ruleFired, level, color }) {
  if (!ruleFired) {
    return (
      <div className="mt-4 flex items-center gap-2 border-t border-white/10 pt-4 text-[10px] tracking-[.15em] text-white/25">
        <GitBranch className="h-3.5 w-3.5" />
        NO RULE CURRENTLY FIRING — DETERMINISTIC ENGINE, NOT AI-GUESSED
      </div>
    );
  }

  // "A = x AND B = y -> LEVEL"  =>  clauses: ["A = x", "B = y"], outcome: "LEVEL"
  const [conditionPart, outcome] = ruleFired.split("->").map((s) => s.trim());
  const clauses = conditionPart.split(/\s+AND\s+/i).map((s) => s.trim());

  return (
    <div className="mt-4 border-t border-white/10 pt-4">
      <div className="mb-3 flex items-center gap-2 text-[9px] tracking-[.2em] text-white/35">
        <GitBranch className="h-3.5 w-3.5" /> SAFETY LOGIC MAP — DETERMINISTIC RULE, NOT AI-GUESSED
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {clauses.map((clause, i) => (
          <div key={clause} className="flex items-center gap-2">
            <span className="rounded border border-white/15 bg-white/[.03] px-3 py-1.5 font-mono text-[10px] text-white/70">
              {clause}
            </span>
            {i < clauses.length - 1 && (
              <span className="text-[9px] tracking-[.15em] text-white/30">AND</span>
            )}
          </div>
        ))}
        <ArrowRight className="h-3.5 w-3.5 text-white/30" />
        <span
          className="rounded border px-3 py-1.5 font-mono text-[10px] font-medium"
          style={{ borderColor: `${color}55`, background: `${color}15`, color }}
        >
          {outcome || level}
        </span>
      </div>
    </div>
  );
}

/**
 * Screen 02 — Operator cockpit. The design reference had no safety status
 * and no start/complete task controls at all -- both are real, working P0
 * features (deterministic safety engine, task lifecycle) that must not be
 * dropped just because the new visual design didn't show them. Merged in
 * here as a safety strip above the Next Best Action block, and lifecycle
 * buttons beside the task progress bar.
 */
export default function Cockpit({ dashboard, onRefresh, operatorId }) {
  const task = dashboard?.current_task;
  const safety = dashboard?.safety;
  const rec = dashboard?.top_recommendation;
  const safetyMeta = SAFETY_META[safety?.level] || SAFETY_META.GREEN;
  const isAcked = dashboard?.safety_acknowledged;

  const [showIssueForm, setShowIssueForm] = useState(false);
  const [issueCategory, setIssueCategory] = useState(ISSUE_CATEGORIES[0]);
  const [issueText, setIssueText] = useState("");
  const [submittingIssue, setSubmittingIssue] = useState(false);
  const [issueSent, setIssueSent] = useState(false);
  const [acking, setAcking] = useState(false);

  const handleStart = async () => {
    if (!task) return;
    await startTask(task.task_id);
    onRefresh?.();
  };
  const handleComplete = async () => {
    if (!task) return;
    await completeTask(task.task_id);
    onRefresh?.();
  };
  const handleAcknowledge = async () => {
    setAcking(true);
    try {
      await acknowledgeSafety();
      onRefresh?.();
    } finally {
      setAcking(false);
    }
  };
  const handleSubmitIssue = async () => {
    if (!issueText.trim()) return;
    setSubmittingIssue(true);
    try {
      await createNote({
        operator_id: operatorId,
        note_type: "issue",
        category: issueCategory,
        text: issueText.trim(),
        task_id: task?.task_id,
      });
      setIssueText("");
      setIssueSent(true);
      setTimeout(() => setIssueSent(false), 3000);
      setShowIssueForm(false);
    } finally {
      setSubmittingIssue(false);
    }
  };

  const estimated = task?.estimated_time_min;
  const currentEta = task?.live_eta_min ?? estimated;
  const etaOverEstimate = currentEta && estimated && currentEta > estimated;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <Eyebrow>OPERATOR COCKPIT / 02</Eyebrow>
          <h1 className="mt-3 text-5xl font-light tracking-[-.05em]">{task?.task_type || "No active task"}</h1>
          <p className="mt-3 text-sm text-white/40">
            {task ? `CURRENT TASK · ${task.machine_id || dashboard?.machine?.machine_id} · ${task.task_id}` : "Awaiting next assignment"}
          </p>
        </div>
        {task && (
          <div className="flex gap-8">
            <Signal label="EXPECTED" value={`${estimated} min`} />
            <Signal
              label="CURRENT ETA"
              value={`${currentEta} min`}
              color={etaOverEstimate ? "#f87171" : "#fbbf24"}
            />
          </div>
        )}
      </div>

      {/* Safety status strip -- real deterministic safety engine (FR-06), not in the design reference */}
      {safety && (
        <div
          className="rounded-2xl border px-6 py-4"
          style={{ borderColor: `${safetyMeta.color}55`, background: `${safetyMeta.color}0f` }}
        >
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <safetyMeta.Icon className="h-5 w-5 shrink-0" style={{ color: safetyMeta.color }} />
              <div>
                <div className="text-[9px] tracking-[.2em]" style={{ color: safetyMeta.color }}>
                  SAFETY · {safety.level}
                </div>
                <div className="mt-1 text-sm text-white/70">{safety.reason}</div>
              </div>
            </div>
            {safety.level !== "GREEN" && (
              <button
                onClick={handleAcknowledge}
                disabled={acking || isAcked}
                className={`flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-[10px] tracking-[.12em] ${
                  isAcked
                    ? "border-white/10 text-white/25"
                    : "border-white/20 text-white/70 hover:border-white/40 hover:text-white"
                }`}
              >
                <Check className="h-3.5 w-3.5" /> {isAcked ? "ACKNOWLEDGED" : acking ? "…" : "ACKNOWLEDGE"}
              </button>
            )}
          </div>
          <SafetyLogicMap ruleFired={safety.rule_fired} level={safety.level} color={safetyMeta.color} />
        </div>
      )}

      <Grid className="bg-[#fbbf24]/[.06] p-8">
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-8">
          <div>
            <div className="flex items-center gap-2 text-[10px] tracking-[.25em] text-[#fbbf24]">
              <Zap className="h-4 w-4" /> NEXT BEST ACTION
            </div>
            <div className="mt-5 text-3xl font-light">
              {rec ? rec.action : "No active recommendations right now."}
            </div>
            <p className="mt-4 max-w-xl text-sm leading-7 text-white/45">
              {rec ? rec.reason : "Keep up the good work."}
            </p>
          </div>
          <ArrowRight className="h-10 w-10 text-[#fbbf24]" />
        </div>
      </Grid>

      {task && (
        <div className="grid gap-8 lg:grid-cols-[1fr_260px]">
          <div>
            <div className="mb-3 flex justify-between text-[9px] tracking-[.2em] text-white/35">
              <span>TASK STATUS</span>
              <span>{task.status?.toUpperCase()}</span>
            </div>
            <div className="h-2 bg-white/10">
              <div
                className="h-2 bg-[#fbbf24]"
                style={{ width: task.status === "Completed" ? "100%" : task.status === "In Progress" ? "54%" : "4%" }}
              />
            </div>
            <div className="mt-8 flex items-center justify-between gap-4">
              <div className="text-[10px] text-white/40">
                {task.task_id} · ETA {currentEta} MIN
              </div>
              {task.status === "Not Started" && (
                <button
                  onClick={handleStart}
                  className="rounded-lg bg-[#fbbf24]/20 px-4 py-2 text-xs font-medium tracking-[.1em] text-[#fbbf24] hover:bg-[#fbbf24]/30"
                >
                  START TASK
                </button>
              )}
              {task.status === "In Progress" && (
                <button
                  onClick={handleComplete}
                  className="rounded-lg bg-sky-500/20 px-4 py-2 text-xs font-medium tracking-[.1em] text-sky-300 hover:bg-sky-500/30"
                >
                  COMPLETE TASK
                </button>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-5">
            <Signal label="WEATHER" value={task.weather || "—"} />
            <Signal label="SKILL LEVEL" value={task.operator_skill || "—"} />
          </div>
        </div>
      )}

      {/* Report an issue -- the input surface that was missing entirely: a
          real operator mid-task needs to be able to tell the system
          something it has no other way of knowing (a delay, a mechanical
          problem, a site condition). Writes a real OperatorNote row that
          surfaces on Shift Handover for the next operator. */}
      {task && (
        <div className="border border-white/10 p-6">
          {!showIssueForm ? (
            <button
              onClick={() => setShowIssueForm(true)}
              className="flex items-center gap-2 text-[10px] tracking-[.15em] text-white/45 hover:text-white"
            >
              <MessageSquarePlus className="h-4 w-4" /> REPORT AN ISSUE ON THIS TASK
            </button>
          ) : (
            <div className="space-y-3">
              <div className="text-[9px] tracking-[.2em] text-white/35">REPORT AN ISSUE — {task.task_id}</div>
              <select
                value={issueCategory}
                onChange={(e) => setIssueCategory(e.target.value)}
                className="w-full max-w-xs bg-white/[.04] border border-white/15 rounded px-3 py-2 text-sm text-white/85"
              >
                {ISSUE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <textarea
                value={issueText}
                onChange={(e) => setIssueText(e.target.value)}
                placeholder="What happened? e.g. 'Hit debris in path, had to reroute around it.'"
                rows={3}
                className="w-full bg-white/[.04] border border-white/15 rounded px-3 py-2 text-sm text-white/85 placeholder:text-white/25"
              />
              <div className="flex gap-3">
                <button
                  onClick={handleSubmitIssue}
                  disabled={submittingIssue || !issueText.trim()}
                  className="rounded-lg bg-[#fbbf24] px-4 py-2 text-xs font-medium tracking-[.1em] text-black disabled:opacity-40"
                >
                  {submittingIssue ? "SENDING…" : "SUBMIT"}
                </button>
                <button
                  onClick={() => { setShowIssueForm(false); setIssueText(""); }}
                  className="rounded-lg border border-white/15 px-4 py-2 text-xs tracking-[.1em] text-white/50"
                >
                  CANCEL
                </button>
              </div>
            </div>
          )}
          {issueSent && (
            <div className="mt-3 text-[10px] tracking-[.1em] text-emerald-300">
              Logged — this will show on your Shift Handover.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
