import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Header } from "../design/primitives";
import { screens } from "../screens/registry";
import { useOperatorData } from "../hooks/useOperatorData";
import DemoRemote from "../components/DemoRemote";

import Arrival from "../screens/Arrival";
import Cockpit from "../screens/Cockpit";
import Live from "../screens/Live";
import Changed from "../screens/Changed";
import Replay from "../screens/Replay";
import WhatIf from "../screens/WhatIf";
import Risk from "../screens/Risk";
import SkillDna from "../screens/SkillDna";
import Training from "../screens/Training";
import Offline from "../screens/Offline";
import Mentor from "../screens/Mentor";
import AlertBudget from "../screens/AlertBudget";
import ShadowExpert from "../screens/ShadowExpert";
import HazardMap from "../screens/HazardMap";
import Handover from "../screens/Handover";

/**
 * App shell: nav + screen router, replacing the old single Dashboard.jsx
 * page. All screens share ONE data hook (useOperatorData) so every screen
 * shows consistent operator/task/ETA/anomaly/recommendation state instead of
 * each independently fetching and potentially drifting out of sync.
 */
export default function Shell({ operatorId, onLogout }) {
  const [active, setActive] = useState("arrival");
  const data = useOperatorData(operatorId);
  const screen = screens.find((s) => s.id === active) ?? screens[0];

  if (data.loading && !data.dashboard) {
    return <div className="min-h-screen flex items-center justify-center bg-[#090909] text-white/40">Loading…</div>;
  }

  const commonProps = {
    dashboard: data.dashboard,
    training: data.training,
    digitalTwin: data.digitalTwin,
    shadowExpert: data.shadowExpert,
    hazardMap: data.hazardMap,
    groupedAlerts: data.groupedAlerts,
    handover: data.handover,
    onRefresh: data.refresh,
    onNavigate: setActive,
    operatorId,
  };

  const renderScreen = () => {
    switch (screen.id) {
      case "arrival": return <Arrival {...commonProps} />;
      case "cockpit": return <Cockpit {...commonProps} />;
      case "live": return <Live {...commonProps} />;
      case "changed": return <Changed {...commonProps} />;
      case "replay": return <Replay {...commonProps} />;
      case "whatif": return <WhatIf {...commonProps} />;
      case "risk": return <Risk {...commonProps} />;
      case "dna": return <SkillDna {...commonProps} />;
      case "training": return <Training {...commonProps} />;
      case "offline": return <Offline {...commonProps} />;
      case "mentor": return <Mentor {...commonProps} />;
      case "alerts": return <AlertBudget {...commonProps} />;
      case "shadow": return <ShadowExpert {...commonProps} />;
      case "hazardmap": return <HazardMap {...commonProps} />;
      case "handover": return <Handover {...commonProps} />;
      default: return null;
    }
  };

  return (
    <main className="min-h-screen bg-[#090909] text-[#f5f5f0] selection:bg-[#fbbf24] selection:text-black">
      <div className="mx-auto max-w-[1600px] px-5 py-5 sm:px-8 lg:px-12">
        <Header screen={screen} offlineMode={data.dashboard?.offline_mode} />
        <div className="grid gap-8 py-8 lg:grid-cols-[220px_1fr]">
          <nav className="flex gap-2 overflow-x-auto pb-2 lg:block lg:space-y-1 lg:pb-0">
            <p className="mb-5 hidden text-[9px] tracking-[.25em] text-white/25 lg:block">
              ALL SCREENS / {screens.length}
            </p>
            {screens.map(({ id, number, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setActive(id)}
                className={`flex shrink-0 items-center gap-3 px-3 py-3 text-left text-[10px] tracking-[.12em] transition lg:w-full ${
                  active === id ? "bg-[#fbbf24] text-black" : "text-white/40 hover:bg-white/5 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{number}</span>
                <span className="hidden sm:inline lg:inline">{label}</span>
                {active === id && <ChevronRight className="ml-auto hidden h-3 w-3 lg:block" />}
              </button>
            ))}
            <button
              onClick={onLogout}
              className="mt-4 flex w-full shrink-0 items-center gap-3 px-3 py-3 text-left text-[10px] tracking-[.12em] text-white/30 hover:bg-white/5 hover:text-white/60 lg:mt-8"
            >
              SIGN OUT
            </button>
          </nav>
          <section key={screen.id} className="animate-slide-in">
            {renderScreen()}
          </section>
        </div>
      </div>
      <DemoRemote offlineMode={data.dashboard?.offline_mode} operatorId={operatorId} onStateChange={data.refresh} />
    </main>
  );
}
