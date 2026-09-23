import { useEffect, useState } from "react";
import { getDigitalTwin } from "../api/client";
import { LineChart, Line, ResponsiveContainer, YAxis, Tooltip } from "recharts";
import { Activity, TrendingUp, TrendingDown, Minus } from "lucide-react";

const TREND_META = {
  improving: { Icon: TrendingUp, color: "text-emerald-400", label: "Improving" },
  declining: { Icon: TrendingDown, color: "text-red-400", label: "Declining" },
  stable: { Icon: Minus, color: "text-gray-400", label: "Stable" },
  "insufficient data": { Icon: Minus, color: "text-gray-500", label: "Not enough history yet" },
};

/**
 * Operator Digital Twin (P2) + Skill Profile Framed as Progress (FR-12): a
 * running profile built from the operator's own task history. FR-12 asks
 * for progress framing ("you cut idle 11%") rather than a bare score, so
 * the computed progress_statement is the headline here -- the raw 0-100
 * scores are demoted to small supporting context underneath, not the story.
 */
export default function DigitalTwin({ operatorId }) {
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!operatorId) return;
    let cancelled = false;
    getDigitalTwin(operatorId)
      .then((d) => !cancelled && setData(d))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [operatorId]);

  if (!data) return null;

  const trend = TREND_META[data.trend] || TREND_META.stable;
  const chartData = data.history.map((h, i) => ({ i, efficiency: h.efficiency_ratio }));

  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-fuchsia-400" />
          <h3 className="text-sm font-semibold text-white">Your Progress</h3>
        </div>
        <div className={`flex items-center gap-1 text-xs font-medium ${trend.color}`}>
          <trend.Icon className="h-3.5 w-3.5" /> {trend.label}
        </div>
      </div>

      <div className="text-sm text-gray-200 bg-black/20 rounded-lg px-3 py-2.5 mb-3">
        {data.progress_statement}
      </div>

      <div className="grid grid-cols-3 gap-2 mb-3">
        <div className="rounded-lg bg-black/30 p-2 text-center">
          <div className="text-sm font-semibold text-white">{data.current_scores.safety_score}</div>
          <div className="text-[10px] text-gray-500">safety</div>
        </div>
        <div className="rounded-lg bg-black/30 p-2 text-center">
          <div className="text-sm font-semibold text-white">{data.current_scores.efficiency_score}</div>
          <div className="text-[10px] text-gray-500">efficiency</div>
        </div>
        <div className="rounded-lg bg-black/30 p-2 text-center">
          <div className="text-sm font-semibold text-white">{data.current_scores.consistency_score}</div>
          <div className="text-[10px] text-gray-500">consistency</div>
        </div>
      </div>

      {chartData.length >= 2 ? (
        <div className="h-16">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <YAxis hide domain={["dataMin - 0.1", "dataMax + 0.1"]} />
              <Tooltip
                contentStyle={{ background: "#111827", border: "1px solid #374151", borderRadius: 8, fontSize: 11 }}
                labelFormatter={() => ""}
                formatter={(v) => [v, "estimated/actual"]}
              />
              <Line type="monotone" dataKey="efficiency" stroke="#e879f9" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="text-xs text-gray-500">Not enough completed tasks yet to chart a trend.</div>
      )}
      <div className="text-[10px] text-gray-500 mt-2">
        Efficiency ratio per completed task (estimated ÷ actual time) — above 1.0 means faster than estimate.
      </div>
    </div>
  );
}
