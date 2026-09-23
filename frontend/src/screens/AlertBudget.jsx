import { Eyebrow, Grid, EmptyState } from "../design/primitives";

/**
 * Screen 12 — Alert Budget (P1 #17). NEW SCREEN: this working feature had no
 * equivalent in the visual design reference, so it's added here in the same
 * dark/amber/technical language rather than dropped. Shows the real grouped
 * signal check -- individual deviation flags collapsed into one recommendation
 * instead of a wall of separate alerts.
 */
export default function AlertBudget({ groupedAlerts }) {
  if (!groupedAlerts) {
    return (
      <div className="space-y-8">
        <div>
          <Eyebrow>ALERT BUDGET / 12</Eyebrow>
          <h1 className="mt-3 text-5xl font-light">One signal,<br /><span className="text-white/35">not a wall of noise.</span></h1>
        </div>
        <EmptyState>No recent task to check for correlated signals.</EmptyState>
      </div>
    );
  }

  const { signals, grouped } = groupedAlerts;
  const fired = Object.entries(signals || {}).filter(([, v]) => v);

  return (
    <div className="space-y-8">
      <div>
        <Eyebrow>ALERT BUDGET / 12</Eyebrow>
        <h1 className="mt-3 text-5xl font-light">One signal,<br /><span className="text-white/35">not a wall of noise.</span></h1>
        <p className="mt-4 max-w-xl text-sm leading-7 text-white/45">
          Correlated signals collapse into a single grouped recommendation instead of separate alerts firing individually.
        </p>
      </div>

      <Grid className="p-8">
        <div className="relative z-10">
          <div className="text-[9px] tracking-[.2em] text-white/35 mb-5">CURRENT SIGNALS</div>
          <div className="flex flex-wrap gap-3">
            {Object.entries(signals || {}).map(([key, value]) => (
              <span
                key={key}
                className={`border px-3 py-2 text-[10px] tracking-[.1em] ${
                  value ? "border-[#fbbf24] bg-[#fbbf24]/10 text-[#fbbf24]" : "border-white/10 text-white/30"
                }`}
              >
                {key.replace(/_/g, " ").toUpperCase()} · {value ? "FIRED" : "NORMAL"}
              </span>
            ))}
          </div>

          {grouped ? (
            <div className="mt-8 border-t border-white/10 pt-7">
              <div className="text-[9px] tracking-[.2em] text-[#fbbf24]">{grouped.headline?.toUpperCase()}</div>
              <p className="mt-4 text-lg font-light">{grouped.likely_cause}</p>
              <p className="mt-4 text-sm text-white/45">{grouped.action}</p>
              <div className="mt-5 text-[10px] text-white/30">
                Grouped from {fired.length} correlated signals: {grouped.grouped_signals?.join(", ")}
              </div>
            </div>
          ) : (
            <div className="mt-8 border-t border-white/10 pt-7 text-sm text-white/40">
              {fired.length < 2
                ? "Fewer than 2 correlated signals — nothing grouped right now."
                : "Signals fired but didn't meet the grouping threshold."}
            </div>
          )}
        </div>
      </Grid>
    </div>
  );
}
