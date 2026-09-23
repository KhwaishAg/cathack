import { Lightbulb } from "lucide-react";

/**
 * "Action Card" (P1 #14): a single, prioritized, plain-language recommendation
 * instead of a wall of raw metrics -- the Next Best Action dispatcher's output
 * surfaced directly to the operator.
 */
export default function ActionCard({ recommendation }) {
  if (!recommendation) {
    return (
      <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-gray-400">
        No active recommendations right now — keep up the good work.
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-4">
      <div className="flex items-start gap-3">
        <Lightbulb className="h-5 w-5 shrink-0 text-sky-400" />
        <div>
          <div className="text-xs uppercase tracking-wide text-sky-400 font-semibold">
            {recommendation.category}
          </div>
          <div className="text-sm text-gray-200 mt-1">{recommendation.reason}</div>
          <div className="text-sm font-medium text-white mt-2">→ {recommendation.action}</div>
        </div>
      </div>
    </div>
  );
}
