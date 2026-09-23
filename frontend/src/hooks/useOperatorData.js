import { useCallback, useEffect, useState } from "react";
import {
  getDashboard,
  getRecommendedTraining,
  getDigitalTwin,
  getShadowExpert,
  getHazardMap,
  getGroupedAlerts,
  getHandover,
} from "../api/client";

/**
 * Central data hook shared across all 15 screens, so every screen reads the
 * SAME live state (dashboard, training, digital twin, shadow expert, hazard
 * map, grouped alerts, handover) rather than each screen independently
 * re-fetching and potentially showing inconsistent numbers for the same
 * operator/task/anomaly. Polls every 4s to pick up DemoRemote-triggered
 * changes, matching the polling interval the old Dashboard.jsx used.
 */
export function useOperatorData(operatorId) {
  const [dashboard, setDashboard] = useState(null);
  const [training, setTraining] = useState([]);
  const [digitalTwin, setDigitalTwin] = useState(null);
  const [shadowExpert, setShadowExpert] = useState(null);
  const [hazardMap, setHazardMap] = useState(null);
  const [groupedAlerts, setGroupedAlerts] = useState(null);
  const [handover, setHandover] = useState(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!operatorId) return;
    await Promise.allSettled([
      getDashboard(operatorId).then(setDashboard).catch(() => {}),
      getRecommendedTraining(operatorId).then(setTraining).catch(() => {}),
      getDigitalTwin(operatorId).then(setDigitalTwin).catch(() => {}),
      getShadowExpert(operatorId).then(setShadowExpert).catch(() => setShadowExpert(null)),
      getHazardMap().then(setHazardMap).catch(() => {}),
      getGroupedAlerts(operatorId).then(setGroupedAlerts).catch(() => setGroupedAlerts(null)),
      getHandover(operatorId).then(setHandover).catch(() => {}),
    ]);
  }, [operatorId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    refresh().then(() => {
      if (!cancelled) setLoading(false);
    });
    const interval = setInterval(refresh, 4000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [refresh]);

  return { dashboard, training, digitalTwin, shadowExpert, hazardMap, groupedAlerts, handover, loading, refresh };
}
