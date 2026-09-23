import { Check, CloudOff, Wifi } from "lucide-react";
import { Eyebrow, Grid } from "../design/primitives";

const CACHED_ITEMS = [
  "Task instructions",
  "Previously synchronized machine information",
  "Safety guidance",
  "Operator profile",
  "Training recommendations",
];

/**
 * Screen 10 — Offline mode. Wired to the REAL offline_mode + last_synced
 * state from the dashboard endpoint (fixed bug: last_synced now stamps on
 * entering offline mode, not leaving it) instead of the design's hardcoded
 * "07:39" and "3 STORED" numbers. Toggle it live via the DemoRemote panel.
 */
export default function Offline({ dashboard }) {
  const offlineMode = dashboard?.offline_mode;
  const lastSynced = dashboard?.last_synced;
  const lastSyncedLabel = lastSynced ? new Date(lastSynced).toLocaleTimeString() : "never";

  if (!offlineMode) {
    return (
      <div className="flex min-h-[calc(100vh-150px)] items-center">
        <div className="mx-auto max-w-2xl text-center">
          <Wifi className="mx-auto h-10 w-10 text-[#fbbf24]" />
          <Eyebrow>OFFLINE CONTINUITY / 10</Eyebrow>
          <h1 className="mt-4 text-6xl font-light">Currently<br /><span className="text-white/35">online.</span></h1>
          <p className="mx-auto mt-6 max-w-md text-sm leading-7 text-white/45">
            Live connection to the fleet is active. Use the demo remote to simulate a connectivity loss.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-[calc(100vh-150px)] items-center">
      <div className="w-full">
        <div className="mx-auto max-w-3xl text-center">
          <CloudOff className="mx-auto h-10 w-10 text-[#fbbf24]" />
          <Eyebrow>OFFLINE CONTINUITY / 10</Eyebrow>
          <h1 className="mt-4 text-6xl font-light">Live data<br /><span className="text-white/35">unavailable.</span></h1>
          <p className="mx-auto mt-6 max-w-md text-sm leading-7 text-white/45">
            The connection to the fleet is currently unavailable. The system will continue with clearly labeled locally cached information.
          </p>
        </div>
        <Grid className="mx-auto mt-10 max-w-3xl p-7">
          <div className="relative z-10 grid gap-8 sm:grid-cols-2">
            <div>
              <div className="flex justify-between text-[9px] tracking-[.2em] text-red-300">
                <span>LIVE DATA</span><span>UNAVAILABLE</span>
              </div>
              <div className="mt-5 text-3xl font-light text-white/35">Last synced {lastSyncedLabel}</div>
            </div>
            <div className="border-l border-white/10 pl-6">
              <div className="text-[9px] tracking-[.2em] text-[#fbbf24]">LOCALLY CACHED DATA</div>
              <ul className="mt-4 space-y-3">
                {CACHED_ITEMS.map((item) => (
                  <li key={item} className="flex items-center gap-2 text-[11px] text-white/55">
                    <Check className="h-3 w-3 text-[#fbbf24]" />{item}
                  </li>
                ))}
              </ul>
              <p className="mt-5 text-[10px] text-white/30">Safety rules continue to evaluate on cached state.</p>
            </div>
          </div>
        </Grid>
      </div>
    </div>
  );
}
