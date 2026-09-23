import { Wifi, WifiOff } from "lucide-react";

/**
 * Shared visual primitives for the "technical dark" screen design (ported
 * from the design reference in /Downloads/cat-operator-companion-design,
 * adapted from Next.js/TSX to this app's Vite/JSX and wired for real data
 * instead of the reference's hardcoded strings).
 */

export function Header({ screen, offlineMode, clock }) {
  return (
    <header className="flex items-center justify-between border-b border-white/[.08] pb-5">
      <div className="flex items-center gap-4">
        <div className="flex h-8 w-8 items-center justify-center bg-[#fbbf24] font-black italic text-black">C</div>
        <div>
          <div className="text-[11px] tracking-[.25em]">CAT / OPERATOR COMPANION</div>
          <div className="mt-1 text-[9px] tracking-[.2em] text-white/35">
            SCREEN {screen.number} · {screen.label.toUpperCase()}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-5 text-[9px] tracking-[.18em] text-white/40">
        {offlineMode ? (
          <span className="flex items-center gap-2 text-red-300">
            <WifiOff className="h-3 w-3" /> OFFLINE
          </span>
        ) : (
          <span className="hidden items-center gap-2 sm:flex">
            <Wifi className="h-3 w-3 text-[#fbbf24]" /> SYNCED
          </span>
        )}
        {clock && <span>{clock}</span>}
      </div>
    </header>
  );
}

export function Eyebrow({ children, tone = "yellow" }) {
  return (
    <p className={`text-xs tracking-[.3em] ${tone === "red" ? "text-red-300" : "text-[#fbbf24]"}`}>
      {children}
    </p>
  );
}

export function Signal({ label, value, note, color = "#fbbf24" }) {
  return (
    <div className="border-l border-white/10 pl-4">
      <div className="text-[9px] tracking-[.2em] text-white/35">{label}</div>
      <div className="mt-2 text-xl font-light" style={{ color }}>{value}</div>
      {note && <div className="mt-1 text-[10px] text-white/30">{note}</div>}
    </div>
  );
}

export function Grid({ children, className = "" }) {
  return (
    <div className={`relative overflow-hidden rounded-[2rem] border border-white/[.09] bg-white/[.025] ${className}`}>
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,.06) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.06) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />
      {children}
    </div>
  );
}

export function MachineLine({ alert = false, machineId = "EXC001" }) {
  return (
    <Grid className="min-h-[290px]">
      <div className="absolute left-6 top-5 text-[9px] tracking-[.25em] text-white/35">
        <span className={`mr-2 inline-block h-1.5 w-1.5 rounded-full ${alert ? "bg-red-400" : "bg-[#fbbf24]"}`} />
        {machineId} / TECHNICAL VIEW
      </div>
      <svg viewBox="0 0 700 320" className="absolute inset-0 h-full w-full" aria-label="Technical excavator">
        <g fill="none" stroke={alert ? "#f87171" : "#fbbf24"} strokeWidth="1.5" opacity=".7">
          <path d="M180 245h270l35-17v-22l-25-12h-56l-34-42-13-7H251l-34 28-35 10v42l-21 20z" />
          <path d="M270 145V98l18-20h45l30 62m-70-62 8-31h32l26 31m-66 19h40" />
          <path d="M348 139 407 70l56-70m-56 70 70 2 45 23-33 17-82-8" />
          <path d="M200 227c-33 0-52 18-52 39s19 39 52 39h220c34 0 56-17 56-39s-22-39-56-39z" opacity=".45" />
          <circle cx="230" cy="266" r="22" />
          <circle cx="390" cy="266" r="22" />
          <path d="M252 266h116m-166 0h18m138 0h18" strokeDasharray="5 7" />
        </g>
      </svg>
      <div className="absolute bottom-5 left-6 text-[9px] tracking-[.22em] text-white/35">{machineId} / EXCAVATOR</div>
      <div className="absolute bottom-5 right-6 text-[9px] tracking-[.18em] text-[#fbbf24]">
        ● {alert ? "DEVIATION" : "ACTIVE"}
      </div>
    </Grid>
  );
}

export function CycleFlow({ steps = ["LOAD", "MOVE", "POSITION", "DUMP", "RETURN"], active = 1 }) {
  return (
    <div className="flex items-center justify-between gap-1 overflow-x-auto py-8">
      {steps.map((step, i) => (
        <div key={step} className="flex min-w-[90px] flex-1 items-center">
          <div
            className={`relative flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-full border ${
              i === active
                ? "border-[#fbbf24] bg-[#fbbf24]/15 text-[#fbbf24] shadow-[0_0_30px_#fbbf2430]"
                : "border-white/15 text-white/40"
            }`}
          >
            <span className="text-[9px] tracking-[.15em]">0{i + 1}</span>
            <span className="mt-1 text-[9px] tracking-[.12em]">{step}</span>
          </div>
          {i < steps.length - 1 && (
            <div className={`mx-2 h-px flex-1 ${i < active ? "bg-[#fbbf24]" : "bg-white/15"}`} />
          )}
        </div>
      ))}
    </div>
  );
}

export function BarCompare({ label, baseline, current, width = "70%" }) {
  return (
    <div className="space-y-3">
      <div className="flex justify-between text-[10px] tracking-[.15em]">
        <span>{label}</span>
        <span className="text-white/40">{current}</span>
      </div>
      <div className="relative h-2 bg-white/10">
        <div className="absolute h-2 bg-white/25" style={{ width: "48%" }} />
        <div className="absolute h-2 bg-[#fbbf24]" style={{ width }} />
      </div>
      <div className="flex justify-between text-[9px] text-white/30">
        <span>BASELINE {baseline}</span>
        <span>CURRENT</span>
      </div>
    </div>
  );
}

export function EmptyState({ children }) {
  return (
    <div className="rounded-[2rem] border border-white/[.09] bg-white/[.02] p-10 text-center text-sm text-white/35">
      {children}
    </div>
  );
}
