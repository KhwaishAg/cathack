import { Eyebrow, Grid, EmptyState } from "../design/primitives";

const RISK_COLOR = { LOW: "#34d399", MEDIUM: "#fbbf24", HIGH: "#f87171" };

/**
 * Screen 14 — Site Hazard Map (P2, lowest priority per SRS since the schema
 * has no GPS field). NEW SCREEN: shows fixed, clearly-labeled work zones
 * (not fabricated coordinates) with risk genuinely computed from real
 * telemetry safety-alert rates per machine.
 */
export default function HazardMap({ hazardMap }) {
  if (!hazardMap) {
    return (
      <div className="space-y-8">
        <div>
          <Eyebrow>SITE HAZARD MAP / 14</Eyebrow>
          <h1 className="mt-3 text-5xl font-light">Zone risk,<br /><span className="text-white/35">computed from real alerts.</span></h1>
        </div>
        <EmptyState>No zone data available.</EmptyState>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <Eyebrow>SITE HAZARD MAP / 14</Eyebrow>
        <h1 className="mt-3 text-5xl font-light">Zone risk,<br /><span className="text-white/35">computed from real alerts.</span></h1>
        <p className="mt-4 max-w-xl text-sm leading-7 text-white/45">
          The schema has no GPS field, so zones are fixed assignments — but each zone's risk is genuinely computed from real telemetry safety-alert rates, not fabricated.
        </p>
        {hazardMap.proximity_breach_active && (
          <div className="mt-4 inline-block border border-red-400/50 bg-red-500/10 px-3 py-2 text-[10px] tracking-[.15em] text-red-300">
            ● ACTIVE PROXIMITY BREACH
          </div>
        )}
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        {hazardMap.zones?.map((zone) => (
          <Grid key={zone.zone} className="p-6">
            <div className="relative z-10">
              <div className="flex items-center justify-between">
                <div className="text-sm font-light">{zone.zone}</div>
                <span
                  className="border px-2 py-1 text-[9px] tracking-[.15em]"
                  style={{ borderColor: `${RISK_COLOR[zone.risk]}55`, color: RISK_COLOR[zone.risk] }}
                >
                  {zone.risk}
                </span>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-3 text-[10px]">
                <div>
                  <div className="text-white/30">TASKS</div>
                  <div className="mt-1 text-white/70">{zone.task_count}</div>
                </div>
                <div>
                  <div className="text-white/30">ALERTS</div>
                  <div className="mt-1 text-white/70">{zone.alert_count}</div>
                </div>
                <div>
                  <div className="text-white/30">RATE</div>
                  <div className="mt-1" style={{ color: RISK_COLOR[zone.risk] }}>{(zone.alert_rate * 100).toFixed(1)}%</div>
                </div>
              </div>
              <div className="mt-4 space-y-1 border-t border-white/10 pt-3">
                {zone.machines?.map((m) => (
                  <div key={m.machine_id} className="flex justify-between text-[10px] text-white/40">
                    <span>{m.machine_id} · {m.machine_type}</span>
                    <span>{m.alert_count} alerts / {m.task_count} tasks</span>
                  </div>
                ))}
              </div>
            </div>
          </Grid>
        ))}
      </div>
    </div>
  );
}
