import { Eyebrow, Grid } from "../design/primitives";

/**
 * Screen 07 — Predictive Risk. FLAGGED AS PLACEHOLDER per explicit
 * instruction: no backend exists yet for a forward-looking trajectory
 * prediction (would need trend extrapolation over the anomaly baseline, not
 * built this pass). Frontend matches the design; the "recommended next
 * action" block below IS wired to the real dispatcher output since that
 * data already exists.
 */
export default function Risk({ dashboard }) {
  const rec = dashboard?.top_recommendation;

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <Eyebrow>CONTEXTUAL PREDICTION / 07</Eyebrow>
          <h1 className="mt-3 text-5xl font-light">Predicted operating deviation.</h1>
          <p className="mt-4 max-w-xl text-sm leading-7 text-white/45">
            Your recent operating pattern is moving away from the expected pattern.
          </p>
        </div>
        <span className="rounded-full border border-amber-400/40 bg-amber-500/10 px-3 py-1 text-[9px] tracking-[.15em] text-amber-300 shrink-0">
          TRAJECTORY NOT YET WIRED
        </span>
      </div>
      <Grid className="p-8">
        <div className="relative z-10">
          <div className="flex items-end justify-between">
            <span className="text-[9px] tracking-[.2em] text-white/35">OPERATING TRAJECTORY</span>
            <span className="text-[9px] tracking-[.2em] text-[#fbbf24]">CURRENT STATE</span>
          </div>
          <div className="my-10 grid grid-cols-4 gap-2">
            <div className="border-t-2 border-white/30 pt-4 text-[10px] tracking-[.15em] text-white/50">CURRENT<br /><span className="mt-2 inline-block text-white">NORMAL</span></div>
            <div className="border-t-2 border-[#fbbf24] pt-4 text-[10px] tracking-[.15em] text-[#fbbf24]">NEXT CYCLE<br /><span className="mt-2 inline-block">WATCH</span></div>
            <div className="border-t-2 border-[#fbbf24] pt-4 text-[10px] tracking-[.15em] text-[#fbbf24]">FOLLOWING<br /><span className="mt-2 inline-block">REVIEW</span></div>
            <div className="border-t-2 border-white/30 pt-4 text-[10px] tracking-[.15em] text-white/50">STABLE<br /><span className="mt-2 inline-block text-white">NORMAL</span></div>
          </div>
          <div className="grid gap-8 border-t border-white/10 pt-7 lg:grid-cols-[1fr_280px]">
            <div>
              <div className="text-[9px] tracking-[.2em] text-white/35">CONTRIBUTING SIGNALS</div>
              <div className="mt-5 flex flex-wrap gap-3">
                {["Increased idle", "Longer cycle duration", "Operating pattern deviation"].map((x) => (
                  <span key={x} className="border border-white/15 px-3 py-2 text-[10px] text-white/55">{x}</span>
                ))}
              </div>
            </div>
            <div className="border-l border-[#fbbf24]/30 pl-6">
              <div className="text-[9px] tracking-[.2em] text-[#fbbf24]">RECOMMENDED NEXT ACTION</div>
              <p className="mt-4 text-lg font-light">{rec?.action || "Keep up the good work."}</p>
              <p className="mt-3 text-[10px] text-white/30">This part IS wired — real dispatcher output.</p>
            </div>
          </div>
        </div>
      </Grid>
    </div>
  );
}
