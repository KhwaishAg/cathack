import { Eyebrow, Grid, Signal, EmptyState } from "../design/primitives";

/**
 * Screen 13 — Shadow Expert (P2). NEW SCREEN: no equivalent in the design
 * reference. Puts the operator's own predicted ETA against what the model
 * predicts an Expert would achieve under identical conditions, plus a real
 * historical idle-time gap vs. expert peers on the same task type -- a
 * concrete "here's exactly what to close" rather than an abstract score.
 */
export default function ShadowExpertScreen({ shadowExpert }) {
  if (!shadowExpert) {
    return (
      <div className="space-y-8">
        <div>
          <Eyebrow>SHADOW EXPERT / 13</Eyebrow>
          <h1 className="mt-3 text-5xl font-light">What an expert<br /><span className="text-white/35">would do here.</span></h1>
        </div>
        <EmptyState>No active task to compare right now.</EmptyState>
      </div>
    );
  }

  const {
    task_type, weather, operator_skill, own_predicted_min, expert_predicted_min,
    gap_min, own_avg_idle_min, expert_avg_idle_min, idle_gap_min, top_factors,
  } = shadowExpert;

  return (
    <div className="space-y-8">
      <div>
        <Eyebrow>SHADOW EXPERT / 13</Eyebrow>
        <h1 className="mt-3 text-5xl font-light">What an expert<br /><span className="text-white/35">would do here.</span></h1>
        <p className="mt-4 max-w-xl text-sm leading-7 text-white/45">
          Same task type, same weather, same machine — your prediction against an Expert-skill operator's.
        </p>
      </div>

      <Grid className="p-8">
        <div className="relative z-10 grid gap-10 lg:grid-cols-[1fr_280px]">
          <div>
            <div className="text-[9px] tracking-[.2em] text-white/35">CONDITIONS</div>
            <div className="mt-3 flex gap-6 text-[10px] tracking-[.12em] text-white/50">
              <span>TASK <b className="text-white">{task_type}</b></span>
              <span>WEATHER <b className="text-white">{weather}</b></span>
              <span>YOUR SKILL <b className="text-white">{operator_skill}</b></span>
            </div>
            <div className="mt-10 grid grid-cols-2 gap-6">
              <div>
                <div className="text-[9px] tracking-[.15em] text-white/35">YOUR PREDICTED ETA</div>
                <div className="mt-2 text-4xl font-light">{own_predicted_min} min</div>
              </div>
              <div>
                <div className="text-[9px] tracking-[.15em] text-[#fbbf24]">EXPERT'S PREDICTED ETA</div>
                <div className="mt-2 text-4xl font-light text-[#fbbf24]">{expert_predicted_min} min</div>
              </div>
            </div>
            <div className="mt-8 text-sm text-white/50">
              Gap to close: <span className="text-[#fbbf24]">{gap_min} min</span>
            </div>
            {top_factors?.length > 0 && (
              <div className="mt-8 border-t border-white/10 pt-6">
                <div className="text-[9px] tracking-[.2em] text-white/35 mb-3">CONTRIBUTING FACTORS</div>
                <div className="space-y-2">
                  {top_factors.map((f) => (
                    <div key={f.factor} className="flex justify-between text-[10px]">
                      <span className="text-white/50">{f.factor}</span>
                      <span className={f.minutes > 0 ? "text-red-300" : "text-emerald-300"}>
                        {f.minutes > 0 ? "+" : ""}{f.minutes} min
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="border-l border-white/10 pl-6">
            <div className="text-[9px] tracking-[.2em] text-white/35">IDLE TIME, THIS TASK TYPE</div>
            <div className="mt-6">
              <Signal label="YOUR AVERAGE" value={own_avg_idle_min != null ? `${own_avg_idle_min} min` : "—"} />
            </div>
            <div className="mt-6">
              <Signal label="EXPERT AVERAGE" value={expert_avg_idle_min != null ? `${expert_avg_idle_min} min` : "—"} color="#fbbf24" />
            </div>
            <div className="mt-6 text-sm text-white/45">
              Idle gap: <span className="text-[#fbbf24]">{idle_gap_min != null ? `${idle_gap_min} min` : "—"}</span>
            </div>
          </div>
        </div>
      </Grid>
    </div>
  );
}
