import { useState } from "react";
import {
  triggerSafetyHazard, clearSafetyHazard,
  triggerSeatbeltUnfastened, clearSeatbeltUnfastened,
  toggleOffline,
} from "../api/client";
import { Radio, X } from "lucide-react";

/**
 * Live "Control Remote" (P1 #11): a hidden panel that lets whoever is
 * presenting trigger live state changes (a safety hazard, offline mode)
 * that the dashboard picks up on its next poll -- makes the demo visibly
 * react in real time without needing websockets or a second operator.
 * Toggle with the floating button; keep it out of the way otherwise.
 */
export default function DemoRemote({ offlineMode, operatorId, onStateChange }) {
  const [open, setOpen] = useState(false);
  const [hazardActive, setHazardActive] = useState(false);
  const [seatbeltActive, setSeatbeltActive] = useState(false);

  const handleHazard = async () => {
    if (hazardActive) {
      await clearSafetyHazard();
      setHazardActive(false);
    } else {
      await triggerSafetyHazard(operatorId);
      setHazardActive(true);
    }
    onStateChange?.();
  };

  const handleSeatbelt = async () => {
    if (seatbeltActive) {
      await clearSeatbeltUnfastened();
      setSeatbeltActive(false);
    } else {
      await triggerSeatbeltUnfastened(operatorId);
      setSeatbeltActive(true);
    }
    onStateChange?.();
  };

  const handleOffline = async () => {
    await toggleOffline();
    onStateChange?.();
  };

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-4 right-4 z-50 flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/20 text-gray-300 text-xs px-3 py-2 backdrop-blur"
        title="Demo control remote"
      >
        <Radio className="h-3.5 w-3.5" />
        Demo
      </button>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 w-64 rounded-xl border border-white/10 bg-gray-900/95 backdrop-blur p-4 shadow-xl">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-300">
          <Radio className="h-3.5 w-3.5" /> Live Control Remote
        </div>
        <button onClick={() => setOpen(false)} className="text-gray-500 hover:text-gray-300">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-2">
        <button
          onClick={handleHazard}
          className={`w-full text-left text-xs rounded px-3 py-2 ${
            hazardActive
              ? "bg-red-500/20 text-red-300"
              : "bg-white/5 text-gray-300 hover:bg-white/10"
          }`}
        >
          {hazardActive ? "Clear proximity hazard" : "Trigger proximity hazard"}
        </button>

        <button
          onClick={handleSeatbelt}
          className={`w-full text-left text-xs rounded px-3 py-2 ${
            seatbeltActive
              ? "bg-amber-500/20 text-amber-300"
              : "bg-white/5 text-gray-300 hover:bg-white/10"
          }`}
        >
          {seatbeltActive ? "Clear seatbelt alert" : "Trigger seatbelt unfastened"}
        </button>

        <button
          onClick={handleOffline}
          className={`w-full text-left text-xs rounded px-3 py-2 ${
            offlineMode
              ? "bg-amber-500/20 text-amber-300"
              : "bg-white/5 text-gray-300 hover:bg-white/10"
          }`}
        >
          {offlineMode ? "Go back online" : "Simulate offline"}
        </button>
      </div>
    </div>
  );
}
