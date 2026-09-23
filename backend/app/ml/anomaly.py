"""
Unusual Behavior Detection (FR-09). Context-aware by construction: the
baseline is per-operator + task_type + weather-bucket (Good/Bad), not a
global or fixed threshold (SRS §8 Weather-Aware Context).

Uses a simple z-score against the operator's own historical mean/stdev for
that (task_type, weather_bucket) combination -- explicitly chosen over a full
Isolation Forest for hackathon data volume (not enough rows per operator to
train a per-operator model), while still being genuinely computed per-context
rather than a fixed cutoff. Upgrade path to Isolation Forest noted in SRS §8
if there's time and enough data volume.
"""
import pandas as pd
from dataclasses import dataclass
from typing import Optional

BAD_WEATHER = {"Rainy", "Windy"}


def weather_bucket(weather: str) -> str:
    return "Bad" if weather in BAD_WEATHER else "Good"


@dataclass
class AnomalyResult:
    is_unusual: bool
    z_score: float
    baseline_mean: float
    baseline_stdev: float
    observed: float
    evidence: dict  # for Anomaly Detective Mode (P1 #18)


def _latest_reading_per_task(telemetry_rows: list[dict]) -> list[dict]:
    """
    Each task now produces MULTIPLE telemetry readings across its duration
    (one every ~5 min, SRS realism fix) with idling_time_min/load_cycles/
    fuel_used_l as running cumulative counters -- an early reading (5 min in)
    and a late reading (55 min in) for the SAME task are not two independent
    observations of "normal idle behavior", they're two snapshots of one
    still-accumulating task. Baselines must compare completed-task totals to
    completed-task totals, so this collapses each task down to its single
    latest (most-cumulative) reading before anything gets averaged.
    """
    latest_by_task: dict[str, dict] = {}
    order_by_task: dict[str, object] = {}
    for t in telemetry_rows:
        task_id = t["task_id"]
        ts = t.get("timestamp")
        if task_id not in latest_by_task or (ts is not None and ts >= order_by_task.get(task_id)):
            latest_by_task[task_id] = t
            order_by_task[task_id] = ts
    return list(latest_by_task.values())


def build_baselines(telemetry_rows: list[dict], tasks_by_id: dict) -> pd.DataFrame:
    """
    telemetry_rows: list of dicts with operator_id, task_id, idling_time_min, load_cycles, fuel_used_l
    tasks_by_id: {task_id: {"task_type": ..., "weather": ...}}
    Returns a DataFrame of per (operator_id, task_type, weather_bucket) baselines,
    built from each task's final (most-cumulative) reading only.
    """
    final_readings = _latest_reading_per_task(telemetry_rows)

    rows = []
    for t in final_readings:
        task = tasks_by_id.get(t["task_id"])
        if not task:
            continue
        rows.append({
            "operator_id": t["operator_id"],
            "task_type": task["task_type"],
            "weather_bucket": weather_bucket(task["weather"]),
            "idling_time_min": t["idling_time_min"],
            "load_cycles": t["load_cycles"],
            "fuel_used_l": t["fuel_used_l"],
        })
    df = pd.DataFrame(rows)
    baselines = df.groupby(["operator_id", "task_type", "weather_bucket"]).agg(
        idle_mean=("idling_time_min", "mean"),
        idle_std=("idling_time_min", "std"),
        cycles_mean=("load_cycles", "mean"),
        cycles_std=("load_cycles", "std"),
        n=("idling_time_min", "count"),
    ).reset_index()
    # Guard against zero/NaN stdev (too few samples) with a sane floor
    baselines["idle_std"] = baselines["idle_std"].fillna(5).clip(lower=3)
    baselines["cycles_std"] = baselines["cycles_std"].fillna(2).clip(lower=1)
    return baselines


def check_anomaly(
    baselines: pd.DataFrame,
    operator_id: str,
    task_type: str,
    weather: str,
    observed_idle: float,
    observed_cycles: float,
    z_threshold: float = 1.8,
) -> AnomalyResult:
    bucket = weather_bucket(weather)
    match = baselines[
        (baselines.operator_id == operator_id)
        & (baselines.task_type == task_type)
        & (baselines.weather_bucket == bucket)
    ]

    if match.empty:
        # No history for this exact combo -- fall back to "not enough data to judge"
        return AnomalyResult(
            is_unusual=False, z_score=0.0, baseline_mean=0.0, baseline_stdev=0.0,
            observed=observed_idle, evidence={"note": "insufficient history for this combination"},
        )

    row = match.iloc[0]
    z = (observed_idle - row.idle_mean) / row.idle_std
    is_unusual = z > z_threshold

    return AnomalyResult(
        is_unusual=bool(is_unusual),
        z_score=round(float(z), 2),
        baseline_mean=round(float(row.idle_mean), 1),
        baseline_stdev=round(float(row.idle_std), 1),
        observed=observed_idle,
        evidence={
            "normal_idle_min": round(float(row.idle_mean), 1),
            "observed_idle_min": observed_idle,
            "delta_min": round(observed_idle - row.idle_mean, 1),
            "load_cycles_delta": round(observed_cycles - row.cycles_mean, 1),
            "weather_bucket": bucket,
            "sample_size": int(row.n),
        },
    )


if __name__ == "__main__":
    from app.database import SessionLocal
    from app.models.models import Telemetry, Task

    db = SessionLocal()
    telemetry_rows = [
        {"operator_id": t.operator_id, "task_id": t.task_id, "idling_time_min": t.idling_time_min,
         "load_cycles": t.load_cycles, "fuel_used_l": t.fuel_used_l}
        for t in db.query(Telemetry).all()
    ]
    tasks_by_id = {t.task_id: {"task_type": t.task_type, "weather": t.weather} for t in db.query(Task).all()}
    db.close()

    baselines = build_baselines(telemetry_rows, tasks_by_id)
    print(baselines.head(10))

    op = telemetry_rows[0]["operator_id"]
    tt = tasks_by_id[telemetry_rows[0]["task_id"]]["task_type"]
    print()
    print("Normal case:", check_anomaly(baselines, op, tt, "Sunny", observed_idle=15, observed_cycles=12))
    print("Anomalous case:", check_anomaly(baselines, op, tt, "Sunny", observed_idle=55, observed_cycles=2))
