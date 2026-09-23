import { useState } from "react";
import { Send } from "lucide-react";
import { Eyebrow, Grid, Signal, EmptyState } from "../design/primitives";
import { createNote } from "../api/client";

/**
 * Screen 15 — Next-Shift Handover Card (P1 #20). Genuinely computed
 * end-of-shift summary -- tasks completed, idle trend, seatbelt flags,
 * recent incidents -- from stored rows, not a template.
 *
 * Previously entirely read-only/auto-generated, which was the biggest gap
 * on this screen: a real handover is exactly where an operator TYPES
 * something for the next person ("left hydraulic stick drifts under heavy
 * load", "watch zone 3, soft ground after the rain"). Now shows any issue
 * notes logged from Cockpit during the shift, plus a free-text box for the
 * operator to write their own handover note -- both real OperatorNote rows.
 */
export default function Handover({ handover, operatorId, onRefresh }) {
  const [noteText, setNoteText] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  if (!handover) {
    return (
      <div className="space-y-8">
        <div>
          <Eyebrow>SHIFT HANDOVER / 15</Eyebrow>
          <h1 className="mt-3 text-5xl font-light">Pass it on,<br /><span className="text-white/35">cleanly.</span></h1>
        </div>
        <EmptyState>No shift history available yet.</EmptyState>
      </div>
    );
  }

  const { operator, machine, tasks_completed, tasks_reviewed, avg_idle_time_min, seatbelt_flags, recent_incidents, notes } = handover;
  const issueNotes = (notes || []).filter((n) => n.note_type === "issue");
  const handoverNotes = (notes || []).filter((n) => n.note_type === "handover");

  const handleSend = async () => {
    if (!noteText.trim()) return;
    setSending(true);
    try {
      await createNote({ operator_id: operatorId, note_type: "handover", text: noteText.trim() });
      setNoteText("");
      setSent(true);
      setTimeout(() => setSent(false), 3000);
      onRefresh?.();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <Eyebrow>SHIFT HANDOVER / 15</Eyebrow>
        <h1 className="mt-3 text-5xl font-light">Pass it on,<br /><span className="text-white/35">cleanly.</span></h1>
        <p className="mt-4 max-w-xl text-sm leading-7 text-white/45">
          One-click summary of {operator?.name}'s last {tasks_reviewed} tasks on {machine?.machine_id || "this machine"}, for the next operator.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Signal label="TASKS COMPLETED" value={`${tasks_completed} / ${tasks_reviewed}`} />
        <Signal label="AVG IDLE TIME" value={avg_idle_time_min != null ? `${avg_idle_time_min} min` : "—"} />
        <Signal
          label="SEATBELT FLAGS"
          value={String(seatbelt_flags ?? 0)}
          color={seatbelt_flags > 0 ? "#f87171" : "#34d399"}
        />
      </div>

      <Grid className="p-8">
        <div className="relative z-10">
          <div className="text-[9px] tracking-[.2em] text-[#fbbf24] mb-5">RECENT SAFETY INCIDENTS</div>
          {recent_incidents?.length > 0 ? (
            <div className="space-y-3">
              {recent_incidents.map((inc, i) => (
                <div key={i} className="flex items-center justify-between border-b border-white/[.07] py-3 text-[11px]">
                  <span className="text-white/60">{inc.type}</span>
                  <span className="text-white/35">{inc.severity}</span>
                  <span className="text-white/30">{inc.status}</span>
                  <span className="text-white/25">{new Date(inc.timestamp).toLocaleString()}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-white/40">No incidents in this shift.</p>
          )}
        </div>
      </Grid>

      {/* Issue reports logged from Cockpit during this shift -- real rows the
          operator typed, not generated commentary. */}
      <div className="border border-white/10 p-6">
        <div className="text-[9px] tracking-[.2em] text-white/35 mb-4">ISSUES REPORTED THIS SHIFT ({issueNotes.length})</div>
        {issueNotes.length > 0 ? (
          <div className="space-y-3">
            {issueNotes.map((n) => (
              <div key={n.id} className="border-b border-white/[.07] pb-3 text-[12px]">
                <div className="flex items-center gap-2 text-white/70">
                  <span className="rounded border border-white/15 px-2 py-0.5 text-[9px] tracking-[.1em] text-white/50">
                    {n.category || "Note"}
                  </span>
                  {n.task_id && <span className="text-[9px] text-white/25">{n.task_id}</span>}
                  <span className="ml-auto text-[9px] text-white/25">{new Date(n.created_at).toLocaleString()}</span>
                </div>
                <p className="mt-2 leading-6 text-white/60">{n.text}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-white/35">No issues reported this shift.</p>
        )}
      </div>

      {/* The real input this screen was missing: a free-text note the
          operator writes themselves for the next person on this machine. */}
      <div className="border border-[#fbbf24]/30 bg-[#fbbf24]/[.04] p-6">
        <div className="text-[9px] tracking-[.2em] text-[#fbbf24] mb-4">LEAVE A NOTE FOR THE NEXT OPERATOR</div>
        {handoverNotes.length > 0 && (
          <div className="mb-4 space-y-2">
            {handoverNotes.map((n) => (
              <div key={n.id} className="text-[12px] text-white/55 border-l-2 border-white/15 pl-3">
                {n.text}
                <span className="ml-2 text-[9px] text-white/25">{new Date(n.created_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
        <textarea
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
          placeholder="e.g. 'Left hydraulic stick drifts slightly under heavy load. Bucket teeth worn on the right side — flag for maintenance.'"
          rows={3}
          className="w-full bg-white/[.04] border border-white/15 rounded px-3 py-2 text-sm text-white/85 placeholder:text-white/25"
        />
        <div className="mt-3 flex items-center gap-3">
          <button
            onClick={handleSend}
            disabled={sending || !noteText.trim()}
            className="flex items-center gap-2 rounded-lg bg-[#fbbf24] px-4 py-2 text-xs font-medium tracking-[.1em] text-black disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" /> {sending ? "SENDING…" : "SEND HANDOVER NOTE"}
          </button>
          {sent && <span className="text-[10px] tracking-[.1em] text-emerald-300">Saved for the next operator.</span>}
        </div>
      </div>
    </div>
  );
}
