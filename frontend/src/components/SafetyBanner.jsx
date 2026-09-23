import { ShieldCheck, ShieldAlert, ShieldX } from "lucide-react";

const LEVEL_STYLES = {
  GREEN: {
    bg: "bg-emerald-500/10 border-emerald-500/40",
    text: "text-emerald-400",
    Icon: ShieldCheck,
  },
  YELLOW: {
    bg: "bg-amber-500/10 border-amber-500/40",
    text: "text-amber-400",
    Icon: ShieldAlert,
  },
  RED: {
    bg: "bg-red-500/10 border-red-500/40 animate-pulse",
    text: "text-red-400",
    Icon: ShieldX,
  },
};

/**
 * Safety status banner. Doubles as the "Visual Safety Logic Map" (P1 #17):
 * when a rule has fired, we show the exact IF/THEN rule text instead of
 * hiding the logic behind a black box -- operators and judges can see
 * precisely why the system flagged something.
 */
export default function SafetyBanner({ safety }) {
  if (!safety) return null;
  const style = LEVEL_STYLES[safety.level] || LEVEL_STYLES.GREEN;
  const { Icon } = style;

  return (
    <div className={`rounded-xl border p-4 ${style.bg}`}>
      <div className="flex items-start gap-3">
        <Icon className={`h-6 w-6 shrink-0 ${style.text}`} />
        <div className="min-w-0">
          <div className={`font-semibold ${style.text}`}>{safety.level} — Safety Status</div>
          <div className="text-sm text-gray-300 mt-0.5">{safety.reason}</div>
          {safety.rule_fired && (
            <div className="mt-2 text-xs font-mono text-gray-400 bg-black/30 rounded px-2 py-1 inline-block">
              rule: {safety.rule_fired}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
