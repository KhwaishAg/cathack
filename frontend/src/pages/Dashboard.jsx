import { useEffect, useState, useCallback } from "react";
import { getDashboard, getRecommendedTraining, startTask, completeTask } from "../api/client";
import SafetyBanner from "../components/SafetyBanner";
import ActionCard from "../components/ActionCard";
import WhatIfSlider from "../components/WhatIfSlider";
import AnomalyDetective from "../components/AnomalyDetective";
import DemoRemote from "../components/DemoRemote";
import OfflineBanner from "../components/OfflineBanner";
import GroupedAlertBanner from "../components/GroupedAlertBanner";
import HandoverCard from "../components/HandoverCard";
import ShadowExpert from "../components/ShadowExpert";
import SiteHazardMap from "../components/SiteHazardMap";
import DigitalTwin from "../components/DigitalTwin";
import { Truck, HardHat, BookOpen, Cloud, CloudRain, Wind, Sun, LogOut } from "lucide-react";

const WEATHER_ICON = {
  Sunny: Sun,
  Cloudy: Cloud,
  Rainy: CloudRain,
  Windy: Wind,
};

export default function Dashboard({ operatorId, onLogout }) {
  const [dashboard, setDashboard] = useState(null);
  const [training, setTraining] = useState([]);
  const [loading, setLoading] = useState(true);
  const [taskActionBusy, setTaskActionBusy] = useState(false);

  const refresh = useCallback(() => {
    if (!operatorId) return;
    getDashboard(operatorId).then(setDashboard).catch(() => {});
    getRecommendedTraining(operatorId).then(setTraining).catch(() => {});
  }, [operatorId]);

  useEffect(() => {
    setLoading(true);
    refresh();
    setLoading(false);
    // Poll so the Live Control Remote's changes show up without a manual refresh.
    const interval = setInterval(refresh, 4000);
    return () => clearInterval(interval);
  }, [refresh]);

  if (loading && !dashboard) {
    return <div className="min-h-screen flex items-center justify-center text-gray-400">Loading dashboard…</div>;
  }

  const handleStartTask = async () => {
    if (!dashboard?.current_task) return;
    setTaskActionBusy(true);
    try {
      await startTask(dashboard.current_task.task_id);
      refresh();
    } finally {
      setTaskActionBusy(false);
    }
  };

  const handleCompleteTask = async () => {
    if (!dashboard?.current_task) return;
    setTaskActionBusy(true);
    try {
      await completeTask(dashboard.current_task.task_id);
      refresh();
    } finally {
      setTaskActionBusy(false);
    }
  };

  const WeatherIcon = dashboard?.current_task ? WEATHER_ICON[dashboard.current_task.weather] || Cloud : Cloud;

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      <header className="border-b border-white/10 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <HardHat className="h-6 w-6 text-yellow-400" />
          <h1 className="text-lg font-semibold">CAT Operator Companion</h1>
        </div>

        <div className="flex items-center gap-3">
          {dashboard?.operator && (
            <span className="text-sm text-gray-300">
              {dashboard.operator.name} <span className="text-gray-500">({dashboard.operator.skill_level})</span>
            </span>
          )}
          <button
            onClick={onLogout}
            className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-gray-200 border border-white/10 rounded-lg px-3 py-1.5"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-6 space-y-5">
        {dashboard && (
          <OfflineBanner offlineMode={dashboard.offline_mode} lastSynced={dashboard.last_synced} />
        )}

        <SafetyBanner safety={dashboard?.safety} />

        <GroupedAlertBanner operatorId={operatorId} />

        <div className="grid md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <div className="flex items-center gap-2 text-xs text-gray-400 mb-1">
              <Truck className="h-4 w-4" /> Assigned Machine
            </div>
            <div className="text-lg font-semibold">
              {dashboard?.machine ? `${dashboard.machine.machine_type} (${dashboard.machine.machine_id})` : "—"}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <div className="flex items-center gap-2 text-xs text-gray-400 mb-1">
              <WeatherIcon className="h-4 w-4" /> Current Conditions
            </div>
            <div className="text-lg font-semibold">{dashboard?.current_task?.weather || "—"}</div>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <div className="flex items-center gap-2 text-xs text-gray-400 mb-1">
              <BookOpen className="h-4 w-4" /> Skill Level
            </div>
            <div className="text-lg font-semibold">{dashboard?.operator?.skill_level || "—"}</div>
          </div>
        </div>

        {dashboard?.current_task && (
          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <div className="text-xs uppercase tracking-wide text-gray-400 mb-2">Current Task</div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-xl font-semibold">{dashboard.current_task.task_type}</div>
                <div className="text-sm text-gray-400 mt-0.5">
                  {dashboard.current_task.status} · estimated {dashboard.current_task.estimated_time_min} min
                  {dashboard.current_task.actual_time_min != null && (
                    <> · actual {dashboard.current_task.actual_time_min} min</>
                  )}
                </div>
              </div>

              {dashboard.current_task.status === "Not Started" && (
                <button
                  onClick={handleStartTask}
                  disabled={taskActionBusy}
                  className="shrink-0 text-sm font-medium bg-emerald-500/20 hover:bg-emerald-500/30 disabled:opacity-50 text-emerald-300 rounded-lg px-4 py-2"
                >
                  Start Task
                </button>
              )}
              {dashboard.current_task.status === "In Progress" && (
                <button
                  onClick={handleCompleteTask}
                  disabled={taskActionBusy}
                  className="shrink-0 text-sm font-medium bg-sky-500/20 hover:bg-sky-500/30 disabled:opacity-50 text-sky-300 rounded-lg px-4 py-2"
                >
                  Complete Task
                </button>
              )}
            </div>
          </div>
        )}

        <div>
          <div className="text-xs uppercase tracking-wide text-gray-400 mb-2">Next Best Action</div>
          <ActionCard recommendation={dashboard?.top_recommendation} />
        </div>

        {dashboard?.current_task && (
          <div className="grid md:grid-cols-2 gap-4">
            <WhatIfSlider task={dashboard.current_task} />
            <AnomalyDetective operatorId={operatorId} task={dashboard.current_task} />
            <ShadowExpert operatorId={operatorId} />
            <DigitalTwin operatorId={operatorId} />
          </div>
        )}

        <HandoverCard operatorId={operatorId} />

        <SiteHazardMap />

        {training.length > 0 && (
          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <div className="text-xs uppercase tracking-wide text-gray-400 mb-3">Recommended Training</div>
            <div className="space-y-2">
              {training.map((t) => (
                <div key={t.training_id} className="rounded-lg bg-black/30 p-3">
                  <div className="text-sm font-medium text-white">{t.title}</div>
                  <div className="text-xs text-gray-400 mt-1 whitespace-pre-line">{t.content}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      <DemoRemote offlineMode={dashboard?.offline_mode} operatorId={operatorId} onStateChange={refresh} />
    </div>
  );
}
