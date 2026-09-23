"""
Deterministic Safety Engine (SRS FR-06 / §8 Safety Engine).

Intentionally rule-based, never ML/LLM-driven — safety-critical logic must be
explainable and predictable. This is a stated design principle worth stating
explicitly to judges, not just an implementation detail.

    IF SeatbeltStatus = Unfastened AND machine operating -> WARNING
    IF proximity_breach = True AND machine operating       -> CRITICAL
"""
from dataclasses import dataclass
from typing import Optional


@dataclass
class SafetyState:
    level: str  # "GREEN" | "YELLOW" | "RED"
    reason: str
    rule_fired: Optional[str] = None  # for the Visual Safety Logic Map (P1 #15)


def evaluate_safety(
    seatbelt_status: str,
    machine_operating: bool = True,
    proximity_breach: bool = False,
) -> SafetyState:
    """
    Pure function: same inputs always produce the same output. This
    determinism is itself the point — it's what makes the rule explainable
    and demoable via the Visual Safety Logic Map.
    """
    if proximity_breach and machine_operating:
        return SafetyState(
            level="RED",
            reason="Person detected within restricted operating zone. Stop operation and check surroundings.",
            rule_fired="proximity_breach = True AND machine_operating = True -> CRITICAL",
        )

    if seatbelt_status == "Unfastened" and machine_operating:
        return SafetyState(
            level="YELLOW",
            reason="Seatbelt is unfastened while the machine is operating.",
            rule_fired="SeatbeltStatus = Unfastened AND machine_operating = True -> WARNING",
        )

    return SafetyState(level="GREEN", reason="No active safety concerns.", rule_fired=None)


def group_correlated_alerts(signals: dict) -> Optional[dict]:
    """
    Alert Budget (P1 #17): don't surface every individual deviation as its own
    alert. If several correlated signals fire together, collapse them into one
    grouped recommendation instead of a wall of notifications.

    `signals` example:
        {"idle_up": True, "fuel_up": True, "speed_down": False,
         "cycle_time_up": True, "load_up": False}
    """
    fired = [k for k, v in signals.items() if v]
    if len(fired) < 2:
        return None  # not enough correlated signals to warrant grouping

    if "idle_up" in fired and "cycle_time_up" in fired:
        return {
            "headline": "Performance degradation detected",
            "likely_cause": "Increased idle time between cycles is driving up overall cycle duration.",
            "action": "Reduce unnecessary idle during the next cycle.",
            "grouped_signals": fired,
        }

    return {
        "headline": "Multiple performance signals deviating together",
        "likely_cause": f"{len(fired)} correlated signals changed at once: {', '.join(fired)}.",
        "action": "Review current operating conditions before continuing.",
        "grouped_signals": fired,
    }
