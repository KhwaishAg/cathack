"""
Next Best Action dispatcher (FR-11). Every detection surface in the app --
safety, anomaly, productivity -- resolves to candidate recommendations here,
and the dispatcher picks ONE top-priority action per operator instead of the
UI showing whichever signal happened to load first.

Priority order (lower number = shown first):
  1. Active safety hazard (from LIVE_STATE / safety engine)      -- priority 0
  2. Confirmed anomaly on the operator's current task            -- priority 1
  3. Productivity gap vs. peers on a specific task type          -- priority 2-4
  4. No standout signal: steady-state encouragement               -- priority 8
This is a real merge across signal types, not just the productivity
heuristic alone -- that heuristic is now one candidate among several.
"""
from collections import defaultdict


def compute_productivity_candidate(operator_id, telemetry, tasks_by_id, peer_avg):
    """Same idle-time-vs-peers heuristic as before, now just one candidate
    the dispatcher considers rather than the only thing it can recommend."""
    op_telemetry = [t for t in telemetry if t.operator_id == operator_id and tasks_by_id.get(t.task_id)]
    if not op_telemetry:
        return None

    per_type_sum, per_type_count = defaultdict(float), defaultdict(int)
    for tel in op_telemetry:
        tt = tasks_by_id[tel.task_id].task_type
        per_type_sum[tt] += tel.idling_time_min
        per_type_count[tt] += 1

    worst_gap, worst_type, worst_idle = 0, None, 0
    for tt, total in per_type_sum.items():
        avg = total / per_type_count[tt]
        gap = avg - peer_avg.get(tt, avg)
        if gap > worst_gap:
            worst_gap, worst_type, worst_idle = gap, tt, avg

    if worst_type and worst_gap > 3:
        return {
            "category": "Productivity",
            "reason": f"Your average idle time on {worst_type} tasks is {worst_idle:.0f} min, {worst_gap:.0f} min above the team average.",
            "action": "Review 'Efficient Idle Management' training before your next shift.",
            "priority": 3,
        }
    return {
        "category": "Productivity",
        "reason": "Your idle time is in line with the team average across your recent tasks.",
        "action": "Keep up your current pacing.",
        "priority": 8,
    }


def compute_safety_candidate(safety_level, safety_reason):
    """Safety always wins the dispatch when active -- priority 0."""
    if safety_level in ("YELLOW", "RED"):
        return {
            "category": "Safety",
            "reason": safety_reason,
            "action": "Stop and address the safety condition before continuing the task.",
            "priority": 0,
        }
    return None


def compute_anomaly_candidate(anomaly_result):
    """A confirmed (non-suppressed) anomaly outranks productivity nudges."""
    if not anomaly_result or not anomaly_result.get("is_unusual") or anomaly_result.get("suppressed"):
        return None
    evidence = anomaly_result.get("evidence", {})
    return {
        "category": "Anomaly",
        "reason": f"Idle time is {evidence.get('delta_min', '?')} min above your normal pattern for this context.",
        "action": "Check in on current conditions before continuing -- this doesn't match your usual pattern.",
        "priority": 1,
    }


def dispatch(candidates: list[dict]) -> dict:
    """Picks the single highest-priority (lowest number) candidate."""
    valid = [c for c in candidates if c]
    if not valid:
        return {
            "category": "Productivity",
            "reason": "No active signals right now.",
            "action": "Keep up the good work.",
            "priority": 9,
        }
    return min(valid, key=lambda c: c["priority"])
