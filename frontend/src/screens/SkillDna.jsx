import { Eyebrow, Grid, Signal, EmptyState } from "../design/primitives";

const STATE_LABEL = (score) => {
  if (score == null) return "—";
  if (score >= 85) return "Strong";
  if (score >= 65) return "Developing";
  return "Needs focus";
};

/**
 * Screen 08 — Operator skill DNA. The design reference's radial layout is
 * kept, but the four qualitative labels (Strong/Developing) are now derived
 * from the REAL computed safety/efficiency/consistency scores (fixed to be
 * genuinely computed per-operator, not the old hardcoded 100/100/100), and
 * the progress_statement (FR-12's actual requirement -- "you cut idle 11%",
 * not a bare score) is shown as the headline, matching what DigitalTwin.jsx
 * surfaced but the visual reference never included at all.
 */
export default function SkillDna({ digitalTwin, dashboard }) {
  if (!digitalTwin) {
    return (
      <div className="space-y-8">
        <div>
          <Eyebrow>OPERATOR PROFILE / 08</Eyebrow>
          <h1 className="mt-3 text-5xl font-light">Your skill DNA.</h1>
        </div>
        <EmptyState>Not enough task history yet to build a profile.</EmptyState>
      </div>
    );
  }

  const { current_scores: scores, progress_statement, trend, operator } = digitalTwin;
  const firstName = operator?.name?.split(" ")[0] || operator?.name || "Operator";

  const nodes = [
    { name: "SAFETY", pos: "top-2 left-1/2 -translate-x-1/2", score: scores.safety_score },
    { name: "EFFICIENCY", pos: "right-4 top-1/2 -translate-y-1/2", score: scores.efficiency_score },
    { name: "CONSISTENCY", pos: "bottom-3 left-1/2 -translate-x-1/2", score: scores.consistency_score },
    { name: "TREND", pos: "left-4 top-1/2 -translate-y-1/2", score: null, label: trend?.toUpperCase() },
  ];

  return (
    <div className="space-y-8">
      <div>
        <Eyebrow>OPERATOR PROFILE / 08</Eyebrow>
        <h1 className="mt-3 text-5xl font-light">Your skill DNA.</h1>
        <p className="mt-4 max-w-xl text-sm leading-7 text-white/45">{progress_statement}</p>
      </div>
      <Grid className="min-h-[430px] p-8">
        <div className="relative z-10 flex min-h-[360px] items-center justify-center">
          <div className="absolute h-[280px] w-[280px] rounded-full border border-[#fbbf24]/20" />
          <div className="absolute h-[190px] w-[190px] rounded-full border border-[#fbbf24]/35" />
          <div className="relative flex h-28 w-28 flex-col items-center justify-center rounded-full border border-[#fbbf24] bg-[#fbbf24]/15 text-center shadow-[0_0_50px_#fbbf2425]">
            <span className="text-xl font-light">{firstName.toUpperCase()}</span>
            <span className="mt-1 text-[8px] tracking-[.18em] text-[#fbbf24]">OPERATOR PROFILE</span>
          </div>
          {nodes.map((n) => (
            <div key={n.name} className={`absolute ${n.pos} w-32 text-center`}>
              <div className="mx-auto h-3 w-3 rounded-full bg-[#fbbf24] shadow-[0_0_20px_#fbbf24]" />
              <div className="mt-3 text-[10px] tracking-[.18em]">{n.name}</div>
              <div className="mt-1 text-[9px] text-white/35">
                {n.score != null ? `${STATE_LABEL(n.score)} (${n.score})` : n.label || "—"}
              </div>
            </div>
          ))}
        </div>
      </Grid>
      <div className="grid gap-4 sm:grid-cols-3">
        <Signal label="SAFETY SCORE" value={`${scores.safety_score}`} />
        <Signal label="EFFICIENCY SCORE" value={`${scores.efficiency_score}`} />
        <Signal label="CONSISTENCY SCORE" value={`${scores.consistency_score}`} />
      </div>
    </div>
  );
}
