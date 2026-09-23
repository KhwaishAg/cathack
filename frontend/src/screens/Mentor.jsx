import { useState } from "react";
import { Sparkles } from "lucide-react";
import { Eyebrow, Grid } from "../design/primitives";

/**
 * Screen 11 — AI Mentor. FLAGGED AS PLACEHOLDER per explicit instruction:
 * this needs a real grounded-AI backend (tool-calling over actual task/
 * telemetry/anomaly data) that doesn't exist yet -- user asked for the
 * frontend only this pass, to be connected later. Matches the design's
 * layout and interaction pattern exactly; the "response" text is clearly
 * marked as a placeholder rather than presented as a real answer.
 */
export default function Mentor({ onNavigate }) {
  const prompts = [
    "Why is my ETA increasing?",
    "What is affecting my cycle time?",
    "What should I focus on improving?",
    "How can I reduce idle time?",
  ];
  const [question, setQuestion] = useState(prompts[0]);
  const [showEvidence, setShowEvidence] = useState(false);

  return (
    <div className="space-y-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <Eyebrow>GROUNDED MENTOR / 11</Eyebrow>
          <h1 className="mt-3 text-6xl font-light">Ask better<br /><span className="text-white/35">questions.</span></h1>
        </div>
        <span className="rounded-full border border-amber-400/40 bg-amber-500/10 px-3 py-1 text-[9px] tracking-[.15em] text-amber-300 shrink-0">
          NOT YET GROUNDED — PLACEHOLDER
        </span>
      </div>
      <div className="grid gap-8 lg:grid-cols-[280px_1fr]">
        <div className="space-y-2">
          {prompts.map((prompt) => (
            <button
              key={prompt}
              onClick={() => setQuestion(prompt)}
              className={`w-full border p-4 text-left text-[11px] leading-5 transition ${
                question === prompt ? "border-[#fbbf24] bg-[#fbbf24]/10 text-white" : "border-white/10 text-white/45 hover:border-white/30"
              }`}
            >
              {prompt}
            </button>
          ))}
        </div>
        <Grid className="p-8">
          <div className="relative z-10">
            <div className="flex items-center gap-3 text-[10px] tracking-[.2em] text-[#fbbf24]">
              <Sparkles className="h-4 w-4" /> MENTOR RESPONSE (PLACEHOLDER)
            </div>
            <div className="mt-8 text-lg text-white/40">{question}</div>
            <p className="mt-6 max-w-2xl text-2xl font-light leading-10">
              This response is not yet grounded in real data — it will call your actual task/telemetry/anomaly endpoints once the backend is built.
            </p>
            <div className="mt-10 border-t border-white/10 pt-5 text-[9px] tracking-[.18em] text-white/35">
              PLANNED GROUNDING: CURRENT TASK · RECENT CYCLES · IDLE TIME · EXPECTED VS ACTUAL PERFORMANCE
            </div>
            <div className="mt-7">
              <div className="text-[9px] tracking-[.2em] text-white/35">CONTINUE</div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  onClick={() => setShowEvidence(true)}
                  className={`border px-3 py-2 text-[9px] tracking-[.12em] hover:border-[#fbbf24] hover:text-white ${
                    showEvidence ? "border-[#fbbf24] text-white" : "border-white/15 text-white/55"
                  }`}
                >
                  WHY?
                </button>
                <button
                  onClick={() => onNavigate("replay")}
                  className="border border-white/15 px-3 py-2 text-[9px] tracking-[.12em] text-white/55 hover:border-[#fbbf24] hover:text-white"
                >
                  SHOW THE CYCLES
                </button>
                <button
                  onClick={() => onNavigate("whatif")}
                  className="border border-[#fbbf24] bg-[#fbbf24]/10 px-3 py-2 text-[9px] tracking-[.12em] text-[#fbbf24]"
                >
                  TRY WHAT-IF (REAL)
                </button>
              </div>
            </div>
            {showEvidence && (
              <div className="mt-5 border-l border-[#fbbf24]/40 pl-4 text-sm leading-6 text-white/50">
                Placeholder evidence text — will pull real evidence from the anomaly/ETA endpoints once wired.
              </div>
            )}
          </div>
        </Grid>
      </div>
    </div>
  );
}
