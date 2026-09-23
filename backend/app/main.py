"""
CAT Operator Companion - FastAPI backend.

Implements SRS P0 core architecture + P1 differentiators:
  - Dashboard data (operators, machines, tasks)
  - Deterministic safety engine (FR-06)
  - Incident logging (FR-07)
  - ETA prediction with explainability (FR-08)
  - Counterfactual "what-if" (FR-12a)
  - Anomaly detection, weather-aware (FR-09)
  - Human-in-the-loop anomaly feedback (FR-09a)
  - Live "Control Remote" demo endpoints (P1 #11)
"""
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from typing import Optional
from datetime import datetime
import random

from app.database import get_db, engine, Base
from app.models import models
from app.schemas import (
    OperatorOut, TaskOut, SafetyStatusOut, PredictionRequest, WhatIfRequest,
    AnomalyCheckRequest, AnomalyFeedbackIn, RecommendationOut,
)
from app.services.safety_engine import evaluate_safety, group_correlated_alerts
from app.services.dispatcher import (
    compute_safety_candidate, compute_anomaly_candidate, compute_productivity_candidate, dispatch,
)
from app.ml.eta_model import predict_duration, load_model
from app.ml.anomaly import build_baselines, check_anomaly, weather_bucket

app = FastAPI(title="CAT Operator Companion API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # hackathon: wide open, tighten later
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- In-memory "live control remote" state (P1 #11) ---
# A hidden panel writes here; the dashboard polls it. This is deliberately
# simple (no websockets needed) to keep build time low while still giving a
# genuinely live-reacting demo.
LIVE_STATE = {
    "proximity_breach": False,
    "seatbelt_unfastened": False,  # live demo trigger for the YELLOW/WARNING safety rule
    "idle_spike_operator_id": None,  # if set, that operator's next telemetry read is spiked
    "offline_mode": False,
    "last_synced": None,
    "safety_acknowledged_reason": None,  # the safety `reason` string the operator last acknowledged
}


@app.on_event("startup")
def startup():
    Base.metadata.create_all(bind=engine)


# ---------- Dashboard ----------

@app.get("/api/operators", response_model=list[OperatorOut])
def list_operators(db: Session = Depends(get_db)):
    return db.query(models.Operator).all()


@app.get("/api/operators/{operator_id}", response_model=OperatorOut)
def get_operator(operator_id: str, db: Session = Depends(get_db)):
    op = db.query(models.Operator).filter_by(operator_id=operator_id).first()
    if not op:
        raise HTTPException(404, "Operator not found")
    return op


@app.get("/api/operators/{operator_id}/dashboard")
def operator_dashboard(operator_id: str, db: Session = Depends(get_db)):
    """Screen 2: everything the daily dashboard needs in one call."""
    op = db.query(models.Operator).filter_by(operator_id=operator_id).first()
    if not op:
        raise HTTPException(404, "Operator not found")

    current_task = (
        db.query(models.Task)
        .filter_by(operator_id=operator_id, status="In Progress")
        .order_by(models.Task.timestamp.asc())
        .first()
    )
    if not current_task:
        current_task = (
            db.query(models.Task)
            .filter_by(operator_id=operator_id, status="Not Started")
            .order_by(models.Task.timestamp.asc())
            .first()
        )

    machine = db.query(models.Machine).filter_by(machine_id=op.assigned_machine_id).first() if op.assigned_machine_id else None

    # Safety: honor live control remote proximity + seatbelt triggers
    proximity_breach = LIVE_STATE["proximity_breach"]
    seatbelt_status = "Unfastened" if LIVE_STATE["seatbelt_unfastened"] else "Fastened"
    safety = evaluate_safety(seatbelt_status, machine_operating=True, proximity_breach=proximity_breach)

    # An acknowledgement only covers the specific condition it was given for
    # -- if a NEW alert fires with a different reason, it must surface again
    # even if the operator dismissed an earlier one this session.
    safety_acknowledged = (
        safety.level == "GREEN"
        or LIVE_STATE["safety_acknowledged_reason"] == safety.reason
    )

    top_recommendation = _dispatch_next_best_action(db, operator_id, safety, current_task)

    return {
        "operator": OperatorOut.model_validate(op),
        "machine": {"machine_id": machine.machine_id, "machine_type": machine.machine_type} if machine else None,
        "current_task": TaskOut.model_validate(current_task) if current_task else None,
        "safety": SafetyStatusOut(level=safety.level, reason=safety.reason, rule_fired=safety.rule_fired),
        "safety_acknowledged": safety_acknowledged,
        "top_recommendation": top_recommendation,
        "offline_mode": LIVE_STATE["offline_mode"],
        "last_synced": LIVE_STATE["last_synced"],
    }


@app.post("/api/safety/acknowledge")
def acknowledge_safety(db: Session = Depends(get_db)):
    """
    A real operator sitting in the cab needs a way to say "I saw this" --
    right now a RED/YELLOW banner just sits there forever with no
    interaction. This doesn't clear the underlying condition (that's the
    Live Control Remote's job in the demo, or a real sensor in production)
    -- it only marks THIS specific reason as seen, so the UI can stop
    pulsing/insisting once the operator has confirmed they noticed it.
    """
    proximity_breach = LIVE_STATE["proximity_breach"]
    seatbelt_status = "Unfastened" if LIVE_STATE["seatbelt_unfastened"] else "Fastened"
    safety = evaluate_safety(seatbelt_status, machine_operating=True, proximity_breach=proximity_breach)
    LIVE_STATE["safety_acknowledged_reason"] = safety.reason
    return {"acknowledged_reason": safety.reason}


@app.post("/api/tasks/start-new")
def start_new_task(operator_id: str, task_type: str, weather: str, db: Session = Depends(get_db)):
    """
    Lets an operator start a task themselves when nothing is pre-assigned,
    instead of the app only ever surfacing a task that was seeded ahead of
    time. This is the real gap in a "how does it know what I'm doing"
    complaint -- a dispatcher system would normally push tasks, but an
    operator still needs a way to begin one on their own initiative (e.g.
    picking up ad-hoc work). Runs the SAME ETA model every other task uses,
    so a self-started task is a first-class task, not a fake one.
    """
    import uuid
    op = db.query(models.Operator).filter_by(operator_id=operator_id).first()
    if not op:
        raise HTTPException(404, "Operator not found")
    if not op.assigned_machine_id:
        raise HTTPException(400, "Operator has no assigned machine")
    machine = db.query(models.Machine).filter_by(machine_id=op.assigned_machine_id).first()

    existing_active = (
        db.query(models.Task)
        .filter(models.Task.operator_id == operator_id, models.Task.status.in_(["Not Started", "In Progress"]))
        .first()
    )
    if existing_active:
        raise HTTPException(400, f"Task {existing_active.task_id} is already active for this operator")

    estimate = predict_duration(task_type, weather, op.skill_level, machine.machine_age_yrs)

    task_id = f"T{uuid.uuid4().hex[:8].upper()}"
    task = models.Task(
        task_id=task_id,
        task_type=task_type,
        weather=weather,
        operator_skill=op.skill_level,
        machine_age_yrs=machine.machine_age_yrs,
        estimated_time_min=estimate["predicted_duration_min"],
        operator_id=operator_id,
        machine_id=machine.machine_id,
        status="In Progress",
        started_at=datetime.utcnow(),
    )
    db.add(task)
    db.commit()
    return {"task_id": task.task_id, "status": task.status, "estimated_time_min": task.estimated_time_min}


def _dispatch_next_best_action(db: Session, operator_id: str, safety, current_task):
    """
    FR-11: merges safety + anomaly + productivity candidates into one ranked
    action, computed fresh on every dashboard load rather than read from a
    stale seeded row -- so it reflects the operator's actual current state
    (e.g. an active safety hazard always wins over a productivity nudge).
    """
    safety_candidate = compute_safety_candidate(safety.level, safety.reason)

    anomaly_candidate = None
    if current_task:
        # A task now has MULTIPLE telemetry readings (one every ~5 min of
        # task time, SRS realism fix) instead of a single snapshot, so "the"
        # reading for a live task is its most recent one by timestamp --
        # idling_time_min/load_cycles are cumulative counters within the
        # task, so the latest reading already reflects everything so far.
        latest_tel = (
            db.query(models.Telemetry)
            .filter_by(operator_id=operator_id, task_id=current_task.task_id)
            .order_by(models.Telemetry.timestamp.desc())
            .first()
        )
        if latest_tel:
            telemetry_rows = [
                {"operator_id": t.operator_id, "task_id": t.task_id, "idling_time_min": t.idling_time_min,
                 "load_cycles": t.load_cycles, "fuel_used_l": t.fuel_used_l, "timestamp": t.timestamp}
                for t in db.query(models.Telemetry).filter(models.Telemetry.task_id != current_task.task_id).all()
            ]
            tasks_by_id_raw = {t.task_id: {"task_type": t.task_type, "weather": t.weather} for t in db.query(models.Task).all()}
            baselines = build_baselines(telemetry_rows, tasks_by_id_raw)
            result = check_anomaly(
                baselines, operator_id, current_task.task_type, current_task.weather,
                latest_tel.idling_time_min, latest_tel.load_cycles,
            )
            anomaly_candidate = compute_anomaly_candidate({
                "is_unusual": result.is_unusual,
                "suppressed": False,
                "evidence": result.evidence,
            })

    # A task now has multiple telemetry readings across its duration (SRS
    # realism fix). idling_time_min is a running cumulative counter within a
    # task, so productivity averages must be computed over each task's FINAL
    # reading only -- averaging every raw reading would mix early low-idle
    # in-progress snapshots into the same pool as completed-task totals and
    # bias every average down. Reduce to one (latest) row per task_id first.
    all_telemetry = db.query(models.Telemetry).order_by(models.Telemetry.timestamp.asc()).all()
    final_telemetry_by_task_id = {}
    for tel in all_telemetry:
        final_telemetry_by_task_id[tel.task_id] = tel  # ascending order -> last write wins = latest reading
    telemetry = list(final_telemetry_by_task_id.values())

    tasks_by_id = {t.task_id: t for t in db.query(models.Task).all()}
    from collections import defaultdict
    sums, counts = defaultdict(float), defaultdict(int)
    for tel in telemetry:
        task = tasks_by_id.get(tel.task_id)
        if not task:
            continue
        sums[task.task_type] += tel.idling_time_min
        counts[task.task_type] += 1
    peer_avg = {tt: sums[tt] / counts[tt] for tt in sums if counts[tt]}
    productivity_candidate = compute_productivity_candidate(operator_id, telemetry, tasks_by_id, peer_avg)

    return dispatch([safety_candidate, anomaly_candidate, productivity_candidate])


@app.get("/api/tasks/{task_id}", response_model=TaskOut)
def get_task(task_id: str, db: Session = Depends(get_db)):
    task = db.query(models.Task).filter_by(task_id=task_id).first()
    if not task:
        raise HTTPException(404, "Task not found")
    return task


@app.get("/api/tasks/{task_id}/telemetry/latest")
def get_latest_telemetry(task_id: str, db: Session = Depends(get_db)):
    """
    Pure read-only surface of the most recent telemetry reading for a task
    (idle time, load cycles, fuel, engine hours -- cumulative counters within
    the task's reading sequence, SRS realism fix). No ML/detection logic
    here, just exposing existing DB rows the frontend's live-state screen
    needs and had no endpoint for.
    """
    tel = (
        db.query(models.Telemetry)
        .filter_by(task_id=task_id)
        .order_by(models.Telemetry.timestamp.desc())
        .first()
    )
    if not tel:
        raise HTTPException(404, "No telemetry found for this task")
    return {
        "task_id": tel.task_id,
        "timestamp": tel.timestamp.isoformat() if tel.timestamp else None,
        "engine_hours": tel.engine_hours,
        "fuel_used_l": tel.fuel_used_l,
        "load_cycles": tel.load_cycles,
        "idling_time_min": tel.idling_time_min,
        "seatbelt_status": tel.seatbelt_status,
        "safety_alert_triggered": tel.safety_alert_triggered,
    }


# ---------- Task lifecycle (P0: view/start/complete) ----------

@app.post("/api/tasks/{task_id}/start")
def start_task(task_id: str, db: Session = Depends(get_db)):
    from datetime import datetime

    task = db.query(models.Task).filter_by(task_id=task_id).first()
    if not task:
        raise HTTPException(404, "Task not found")
    if task.status != "Not Started":
        raise HTTPException(400, f"Task is already '{task.status}', cannot start again")

    task.status = "In Progress"
    task.started_at = datetime.utcnow()
    db.commit()
    return {"task_id": task.task_id, "status": task.status, "started_at": task.started_at.isoformat()}


@app.post("/api/tasks/{task_id}/complete")
def complete_task(task_id: str, actual_time_min: Optional[float] = None, db: Session = Depends(get_db)):
    """
    Completes a task. If actual_time_min isn't supplied (the normal demo
    path, since a real shift takes far longer than a live demo), falls back
    to the task's own estimated_time_min scaled by a small random variance --
    honest about being a stand-in for real elapsed time, not a fabricated
    "measured" duration.
    """
    task = db.query(models.Task).filter_by(task_id=task_id).first()
    if not task:
        raise HTTPException(404, "Task not found")
    if task.status == "Completed":
        raise HTTPException(400, "Task is already completed")

    if actual_time_min is None:
        actual_time_min = round(task.estimated_time_min * random.uniform(0.9, 1.15), 1)

    task.status = "Completed"
    task.actual_time_min = actual_time_min
    db.commit()

    # No stored recommendation to refresh -- Next Best Action is now computed
    # live on every dashboard load (see _dispatch_next_best_action), so this
    # task's new actual_time_min is reflected on the operator's very next poll.
    return {"task_id": task.task_id, "status": task.status, "actual_time_min": task.actual_time_min}


# ---------- Safety (FR-06, FR-07) ----------

@app.get("/api/safety/status")
def safety_status():
    """Reads live control-remote state so the demo can react instantly."""
    safety = evaluate_safety(
        seatbelt_status="Unfastened" if LIVE_STATE.get("seatbelt_unfastened") else "Fastened",
        machine_operating=True,
        proximity_breach=LIVE_STATE["proximity_breach"],
    )
    return SafetyStatusOut(level=safety.level, reason=safety.reason, rule_fired=safety.rule_fired)


@app.get("/api/safety/incidents")
def list_incidents(operator_id: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(models.SafetyIncident)
    if operator_id:
        q = q.filter_by(operator_id=operator_id)
    return q.order_by(models.SafetyIncident.timestamp.desc()).limit(20).all()


# ---------- ETA Prediction (FR-08) ----------

@app.post("/api/predict/eta")
def predict_eta(req: PredictionRequest):
    if load_model() is None:
        raise HTTPException(503, "ETA model not trained. Run `python -m app.ml.eta_model` first.")
    return predict_duration(req.task_type, req.weather, req.operator_skill, req.machine_age_yrs)


@app.post("/api/predict/what-if")
def what_if(req: WhatIfRequest):
    """
    Counterfactual Mentor (FR-12a) / Interactive What-If Slider (P1 #12).
    Recomputes ETA with idle time conceptually reduced by adjusting the
    weather/skill-driven prediction proportionally -- a simple, defensible
    approximation for a hackathon build without a separate idle-specific model.
    """
    if load_model() is None:
        raise HTTPException(503, "ETA model not trained.")

    base = predict_duration(req.task_type, req.weather, req.operator_skill, req.machine_age_yrs)
    # crude but explainable: assume idle makes up ~30% of task time on average,
    # and scale that portion down by the requested reduction percentage.
    idle_share = 0.30
    reduction = base["predicted_duration_min"] * idle_share * (req.idle_reduction_pct / 100)
    optimized = round(base["predicted_duration_min"] - reduction, 1)

    return {
        "actual_estimate_min": base["predicted_duration_min"],
        "optimized_estimate_min": optimized,
        "time_saved_min": round(base["predicted_duration_min"] - optimized, 1),
        "top_factors": base["top_factors"],
    }


# ---------- Operator Digital Twin (P2) ----------

@app.get("/api/digital-twin/{operator_id}")
def digital_twin(operator_id: str, db: Session = Depends(get_db)):
    """
    A per-operator trend view built from their own task history in
    chronological order: for each completed task, computes an efficiency
    ratio (estimated/actual -- >1 means faster than estimate) and idle time,
    so the trend line reflects real task-by-task variation rather than a
    synthetic curve. This is what "digital twin" means here: a running,
    genuinely computed profile, not a static score.
    """
    op = db.query(models.Operator).filter_by(operator_id=operator_id).first()
    if not op:
        raise HTTPException(404, "Operator not found")

    tasks = (
        db.query(models.Task)
        .filter_by(operator_id=operator_id, status="Completed")
        .order_by(models.Task.timestamp.asc())
        .all()
    )
    # A task now has multiple telemetry readings across its duration (SRS
    # realism fix), so "the" reading per task means two different things
    # here: idle_time_min wants the FINAL cumulative reading (idling_time_min
    # is a running counter), while seatbelt_flag should catch an unsafe
    # moment ANYWHERE during the task, not just whichever reading happens
    # to be last -- a mid-task seatbelt event is still a real event even if
    # the operator buckled back up before the task ended.
    all_task_telemetry = (
        db.query(models.Telemetry)
        .filter(models.Telemetry.task_id.in_([t.task_id for t in tasks]))
        .order_by(models.Telemetry.timestamp.asc())
        .all()
    )
    final_telemetry_by_task: dict[str, models.Telemetry] = {}
    any_unsafe_by_task: dict[str, bool] = {}
    for tel in all_task_telemetry:
        final_telemetry_by_task[tel.task_id] = tel  # ascending order -> last write wins = latest reading
        any_unsafe_by_task[tel.task_id] = any_unsafe_by_task.get(tel.task_id, False) or (tel.seatbelt_status == "Unfastened")

    points = []
    for t in tasks:
        tel = final_telemetry_by_task.get(t.task_id)
        efficiency = round(t.estimated_time_min / t.actual_time_min, 2) if t.actual_time_min else None
        points.append({
            "task_id": t.task_id,
            "timestamp": t.timestamp.isoformat(),
            "task_type": t.task_type,
            "weather": t.weather,
            "efficiency_ratio": efficiency,
            "idle_time_min": tel.idling_time_min if tel else None,
            "seatbelt_flag": any_unsafe_by_task.get(t.task_id, False),
        })

    # Simple trend: compare first-half vs second-half average efficiency,
    # so "improving" / "declining" is a real comparison, not a guess.
    trend = "insufficient data"
    progress_statement = "Not enough completed tasks yet to show a trend."
    if len(points) >= 4:
        mid = len(points) // 2
        first_half = [p["efficiency_ratio"] for p in points[:mid] if p["efficiency_ratio"]]
        second_half = [p["efficiency_ratio"] for p in points[mid:] if p["efficiency_ratio"]]
        if first_half and second_half:
            f_avg, s_avg = sum(first_half) / len(first_half), sum(second_half) / len(second_half)
            if s_avg > f_avg * 1.05:
                trend = "improving"
            elif s_avg < f_avg * 0.95:
                trend = "declining"
            else:
                trend = "stable"

        # FR-12: frame skill progress in plain, concrete terms ("you cut idle
        # 11%") instead of a bare score -- computed from the same real
        # first-half-vs-second-half idle-time comparison, not a template.
        first_idle = [p["idle_time_min"] for p in points[:mid] if p["idle_time_min"] is not None]
        second_idle = [p["idle_time_min"] for p in points[mid:] if p["idle_time_min"] is not None]
        if first_idle and second_idle:
            f_idle_avg = sum(first_idle) / len(first_idle)
            s_idle_avg = sum(second_idle) / len(second_idle)
            if f_idle_avg > 0:
                idle_change_pct = round((f_idle_avg - s_idle_avg) / f_idle_avg * 100)
                if idle_change_pct >= 3:
                    progress_statement = f"You cut idle time {idle_change_pct}% over your last {len(points)} tasks — keep it up."
                elif idle_change_pct <= -3:
                    progress_statement = f"Idle time is up {abs(idle_change_pct)}% over your last {len(points)} tasks — worth a look."
                else:
                    progress_statement = f"Your idle time has stayed steady over your last {len(points)} tasks."

    # BUG FIX: these three scores were being read straight off the Operator
    # row's safety_score/efficiency_score/consistency_score columns, which
    # are created with default=100.0 and NEVER updated anywhere in the
    # codebase -- every operator showed a flat 100/100/100 regardless of
    # actual history. Compute them for real from the same per-task history
    # already built above, instead of reading a dead placeholder column.
    if points:
        # Safety: % of completed tasks with no unsafe (seatbelt) moment.
        unsafe_count = sum(1 for p in points if p["seatbelt_flag"])
        safety_score = round(100 * (1 - unsafe_count / len(points)), 1)

        # Efficiency: average efficiency ratio (estimated/actual), capped at
        # 100 -- a ratio of 1.0 (right on estimate) or better maps to 100.
        eff_ratios = [p["efficiency_ratio"] for p in points if p["efficiency_ratio"] is not None]
        efficiency_score = round(min(100.0, 100 * (sum(eff_ratios) / len(eff_ratios))), 1) if eff_ratios else 100.0

        # Consistency: how tightly efficiency ratio clusters task-to-task --
        # low spread (stdev) = consistent performance = high score. Scaled so
        # a stdev of 0 -> 100, a stdev of 0.5+ -> near 0.
        if len(eff_ratios) >= 2:
            mean_eff = sum(eff_ratios) / len(eff_ratios)
            variance = sum((r - mean_eff) ** 2 for r in eff_ratios) / len(eff_ratios)
            stdev = variance ** 0.5
            consistency_score = round(max(0.0, 100 * (1 - stdev / 0.5)), 1)
        else:
            consistency_score = 100.0
    else:
        safety_score, efficiency_score, consistency_score = 100.0, 100.0, 100.0

    return {
        "operator": {"operator_id": op.operator_id, "name": op.name, "skill_level": op.skill_level},
        "progress_statement": progress_statement,
        "current_scores": {
            "safety_score": safety_score,
            "efficiency_score": efficiency_score,
            "consistency_score": consistency_score,
        },
        "trend": trend,
        "history": points,
    }


# ---------- Site Hazard Map (P2) ----------

# The official schema has no GPS/geo field for machines, so zones are a
# fixed, clearly-labeled assignment (not fabricated coordinates) -- risk
# per zone is genuinely computed from real telemetry safety-alert counts.
SITE_ZONES = ["North Excavation", "East Trenching", "South Loading Yard", "West Grading Site"]


@app.get("/api/site/hazard-map")
def site_hazard_map(db: Session = Depends(get_db)):
    machines = db.query(models.Machine).all()
    zone_for = {m.machine_id: SITE_ZONES[i % len(SITE_ZONES)] for i, m in enumerate(machines)}

    zones = {z: {"zone": z, "machines": [], "alert_count": 0, "task_count": 0} for z in SITE_ZONES}

    for m in machines:
        zone = zone_for[m.machine_id]
        # A task now has multiple telemetry readings across its duration
        # (SRS realism fix), so counting raw telemetry rows as "tasks" would
        # massively inflate task_count (10-15x) and silently crush the alert
        # rate. Count distinct tasks, and a task counts as an alert if ANY of
        # its readings triggered one (a mid-task safety event is real even if
        # it didn't persist to the final reading).
        telemetry = db.query(models.Telemetry).filter_by(machine_id=m.machine_id).all()
        tasks_with_alert = {t.task_id for t in telemetry if t.safety_alert_triggered == "Yes"}
        distinct_task_ids = {t.task_id for t in telemetry}
        alert_count = len(tasks_with_alert)
        task_count = len(distinct_task_ids)
        zones[zone]["machines"].append({
            "machine_id": m.machine_id,
            "machine_type": m.machine_type,
            "status": m.status,
            "alert_count": alert_count,
            "task_count": task_count,
        })
        zones[zone]["alert_count"] += alert_count
        zones[zone]["task_count"] += task_count

    result = []
    for z in zones.values():
        rate = z["alert_count"] / z["task_count"] if z["task_count"] else 0
        risk = "HIGH" if rate > 0.15 else "MEDIUM" if rate > 0.05 else "LOW"
        z["alert_rate"] = round(rate, 3)
        z["risk"] = risk
        result.append(z)

    for z in result:
        z["active_hazard"] = False

    return {"zones": result, "proximity_breach_active": LIVE_STATE["proximity_breach"]}


# ---------- Shadow Expert (P2) ----------

@app.get("/api/shadow-expert/{operator_id}")
def shadow_expert(operator_id: str, db: Session = Depends(get_db)):
    """
    Compares the operator's current task ETA prediction against what the
    model predicts an Expert-skill operator would achieve under the exact
    same task_type/weather/machine_age -- a concrete, genuinely computed
    "here's the gap to close" instead of an abstract skill score. Also
    surfaces the operator's own historical idle-time gap vs. expert peers
    on the same task type, from real telemetry, not a canned number.
    """
    if load_model() is None:
        raise HTTPException(503, "ETA model not trained.")

    op = db.query(models.Operator).filter_by(operator_id=operator_id).first()
    if not op:
        raise HTTPException(404, "Operator not found")

    task = (
        db.query(models.Task)
        .filter_by(operator_id=operator_id, status="Not Started")
        .first()
        or db.query(models.Task)
        .filter_by(operator_id=operator_id, status="In Progress")
        .first()
    )
    if not task:
        raise HTTPException(404, "No active task found for this operator")

    own_prediction = predict_duration(task.task_type, task.weather, op.skill_level, task.machine_age_yrs)
    expert_prediction = predict_duration(task.task_type, task.weather, "Expert", task.machine_age_yrs)

    gap_min = round(own_prediction["predicted_duration_min"] - expert_prediction["predicted_duration_min"], 1)

    # Real idle-time comparison: this operator's avg idle on this task_type
    # vs. the avg idle of all Expert-skill operators on the same task_type.
    # idling_time_min is a running cumulative counter within a task (SRS
    # realism fix), so averaging every raw reading would mix early
    # (low-idle) in-progress snapshots in with completed-task totals and
    # bias the average down. Reduce to each task's final reading first.
    def _final_idle_per_task(telemetry_rows):
        latest_by_task = {}
        latest_ts_by_task = {}
        for t in telemetry_rows:
            if t.task_id not in latest_by_task or t.timestamp >= latest_ts_by_task[t.task_id]:
                latest_by_task[t.task_id] = t.idling_time_min
                latest_ts_by_task[t.task_id] = t.timestamp
        return list(latest_by_task.values())

    own_telemetry = (
        db.query(models.Telemetry)
        .join(models.Task, models.Telemetry.task_id == models.Task.task_id)
        .filter(models.Task.operator_id == operator_id, models.Task.task_type == task.task_type)
        .all()
    )
    expert_ids = [o.operator_id for o in db.query(models.Operator).filter_by(skill_level="Expert").all()]
    expert_telemetry = (
        db.query(models.Telemetry)
        .join(models.Task, models.Telemetry.task_id == models.Task.task_id)
        .filter(models.Task.operator_id.in_(expert_ids), models.Task.task_type == task.task_type)
        .all()
    ) if expert_ids else []

    own_idle_per_task = _final_idle_per_task(own_telemetry)
    expert_idle_per_task = _final_idle_per_task(expert_telemetry)

    own_avg_idle = round(sum(own_idle_per_task) / len(own_idle_per_task), 1) if own_idle_per_task else None
    expert_avg_idle = round(sum(expert_idle_per_task) / len(expert_idle_per_task), 1) if expert_idle_per_task else None

    return {
        "task_type": task.task_type,
        "weather": task.weather,
        "operator_skill": op.skill_level,
        "own_predicted_min": own_prediction["predicted_duration_min"],
        "expert_predicted_min": expert_prediction["predicted_duration_min"],
        "gap_min": gap_min,
        "own_avg_idle_min": own_avg_idle,
        "expert_avg_idle_min": expert_avg_idle,
        "idle_gap_min": round(own_avg_idle - expert_avg_idle, 1) if (own_avg_idle is not None and expert_avg_idle is not None) else None,
        "top_factors": own_prediction["top_factors"],
    }


# ---------- Anomaly Detection (FR-09, FR-09a) ----------

def _get_baselines(db: Session):
    telemetry_rows = [
        {"operator_id": t.operator_id, "task_id": t.task_id, "idling_time_min": t.idling_time_min,
         "load_cycles": t.load_cycles, "fuel_used_l": t.fuel_used_l, "timestamp": t.timestamp}
        for t in db.query(models.Telemetry).all()
    ]
    tasks_by_id = {t.task_id: {"task_type": t.task_type, "weather": t.weather} for t in db.query(models.Task).all()}
    return build_baselines(telemetry_rows, tasks_by_id)


@app.post("/api/anomaly/check")
def anomaly_check(req: AnomalyCheckRequest, db: Session = Depends(get_db)):
    baselines = _get_baselines(db)

    # Check for a stored human-in-the-loop explanation first (FR-09a)
    condition_key = f"weather={req.weather}"
    feedback = (
        db.query(models.AnomalyFeedback)
        .filter_by(operator_id=req.operator_id, task_type=req.task_type, condition_key=condition_key)
        .first()
    )

    result = check_anomaly(
        baselines, req.operator_id, req.task_type, req.weather,
        req.observed_idle, req.observed_cycles,
    )

    if result.is_unusual and feedback:
        return {
            "is_unusual": False,
            "suppressed": True,
            "reason": f"Previously explained: \"{feedback.reason}\" — not re-flagging.",
            "evidence": result.evidence,
        }

    return {
        "is_unusual": result.is_unusual,
        "suppressed": False,
        "z_score": result.z_score,
        "evidence": result.evidence,
    }


@app.post("/api/anomaly/feedback")
def anomaly_feedback(fb: AnomalyFeedbackIn, db: Session = Depends(get_db)):
    """FR-09a: operator explains an anomaly once; it won't re-fire for this context."""
    entry = models.AnomalyFeedback(
        operator_id=fb.operator_id,
        task_type=fb.task_type,
        condition_key=fb.condition_key,
        reason=fb.reason,
    )
    db.add(entry)
    db.commit()
    return {"status": "stored"}


# ---------- Live Control Remote (P1 #11) ----------

@app.post("/api/demo/trigger-safety-hazard")
def trigger_safety_hazard(operator_id: Optional[str] = None, db: Session = Depends(get_db)):
    """
    FR-07: every alert writes a SafetyIncident row, including one triggered
    live from the demo remote -- not just a flip of in-memory state. When an
    operator_id is given (the frontend passes the logged-in operator), the
    incident is attributed to them and their currently assigned machine.
    """
    LIVE_STATE["proximity_breach"] = True

    if operator_id:
        op = db.query(models.Operator).filter_by(operator_id=operator_id).first()
        if op:
            current_task = (
                db.query(models.Task)
                .filter(models.Task.operator_id == operator_id, models.Task.status.in_(["In Progress", "Not Started"]))
                .order_by(models.Task.timestamp.asc())
                .first()
            )
            db.add(models.SafetyIncident(
                operator_id=operator_id,
                machine_id=op.assigned_machine_id,
                task_id=current_task.task_id if current_task else None,
                type="Proximity",
                severity="High",
                response="Live hazard triggered via demo control remote",
                status="Open",
            ))
            db.commit()

    return {"status": "triggered", "proximity_breach": True}


@app.post("/api/demo/clear-safety-hazard")
def clear_safety_hazard():
    LIVE_STATE["proximity_breach"] = False
    return {"status": "cleared"}


@app.post("/api/demo/trigger-seatbelt-unfastened")
def trigger_seatbelt_unfastened(operator_id: Optional[str] = None, db: Session = Depends(get_db)):
    """
    The seatbelt/YELLOW rule (evaluate_safety's second branch) existed in the
    engine from the start but had NO live demo trigger -- every call site
    either hardcoded seatbelt_status="Fastened" or read a LIVE_STATE key that
    was never set, so only proximity/RED could ever be demoed live. This
    closes that gap the same way trigger-safety-hazard does for proximity:
    flips the live state AND writes a real SafetyIncident row.
    """
    LIVE_STATE["seatbelt_unfastened"] = True

    if operator_id:
        op = db.query(models.Operator).filter_by(operator_id=operator_id).first()
        if op:
            current_task = (
                db.query(models.Task)
                .filter(models.Task.operator_id == operator_id, models.Task.status.in_(["In Progress", "Not Started"]))
                .order_by(models.Task.timestamp.asc())
                .first()
            )
            db.add(models.SafetyIncident(
                operator_id=operator_id,
                machine_id=op.assigned_machine_id,
                task_id=current_task.task_id if current_task else None,
                type="Seatbelt",
                severity="Medium",
                response="Live seatbelt-unfastened triggered via demo control remote",
                status="Open",
            ))
            db.commit()

    return {"status": "triggered", "seatbelt_unfastened": True}


@app.post("/api/demo/clear-seatbelt-unfastened")
def clear_seatbelt_unfastened():
    LIVE_STATE["seatbelt_unfastened"] = False
    return {"status": "cleared"}


@app.post("/api/demo/spike-idle-time")
def spike_idle_time(operator_id: str):
    LIVE_STATE["idle_spike_operator_id"] = operator_id
    return {"status": "spiking idle time for", "operator_id": operator_id}


@app.post("/api/demo/toggle-offline")
def toggle_offline(db: Session = Depends(get_db)):
    """
    P1 #19: Offline Mode UI illusion -- flips a state flag the dashboard reads.

    BUG FIX: last_synced was only ever being stamped when going BACK online,
    so a fresh offline toggle showed no timestamp at all -- exactly backwards
    from the SRS's "cached-data view with a visible last-synced timestamp."
    The moment that actually needs stamping is the transition INTO offline
    mode: "here's when we last had a live connection, before we went dark."
    """
    from datetime import datetime
    LIVE_STATE["offline_mode"] = not LIVE_STATE["offline_mode"]
    if LIVE_STATE["offline_mode"]:
        LIVE_STATE["last_synced"] = datetime.utcnow().isoformat()
    return {"offline_mode": LIVE_STATE["offline_mode"], "last_synced": LIVE_STATE["last_synced"]}


@app.get("/api/demo/state")
def demo_state():
    return LIVE_STATE


# ---------- Alert Budget (P1 #17) ----------

@app.get("/api/alerts/grouped/{operator_id}")
def grouped_alerts(operator_id: str, db: Session = Depends(get_db)):
    """
    Computes real correlated-signal flags for an operator's most recent task
    vs. their own historical baseline for that (task_type, weather_bucket),
    then runs them through group_correlated_alerts (Alert Budget, P1 #17) so
    the UI shows one grouped recommendation instead of a wall of alerts.

    The latest task's own telemetry is excluded when building the baseline --
    otherwise a spike in the very row being checked drags its own baseline
    up with it and never reads as anomalous against itself.
    """
    # "Most recent task" here means the most recent one that actually HAS
    # telemetry -- a "Not Started" task legitimately has zero readings (it
    # hasn't begun), which is much more common now that a task's telemetry
    # only appears once it's underway (SRS realism fix), so simply taking
    # the single most-recent-by-timestamp task would 404 far more often than
    # it should. Walk back through recent tasks until one with readings.
    candidate_tasks = (
        db.query(models.Task)
        .filter_by(operator_id=operator_id)
        .order_by(models.Task.timestamp.desc())
        .limit(10)
        .all()
    )
    if not candidate_tasks:
        raise HTTPException(404, "No tasks found for this operator")

    latest_task = None
    latest_telemetry = None
    for candidate in candidate_tasks:
        tel = (
            db.query(models.Telemetry)
            .filter_by(operator_id=operator_id, task_id=candidate.task_id)
            .order_by(models.Telemetry.timestamp.desc())
            .first()
        )
        if tel:
            latest_task, latest_telemetry = candidate, tel
            break

    if not latest_telemetry:
        raise HTTPException(404, "No telemetry found for this operator's recent tasks")

    telemetry_rows = [
        {"operator_id": t.operator_id, "task_id": t.task_id, "idling_time_min": t.idling_time_min,
         "load_cycles": t.load_cycles, "fuel_used_l": t.fuel_used_l, "timestamp": t.timestamp}
        for t in db.query(models.Telemetry).filter(models.Telemetry.task_id != latest_task.task_id).all()
    ]
    tasks_by_id = {t.task_id: {"task_type": t.task_type, "weather": t.weather} for t in db.query(models.Task).all()}
    baselines = build_baselines(telemetry_rows, tasks_by_id)

    bucket = weather_bucket(latest_task.weather)
    match = baselines[
        (baselines.operator_id == operator_id)
        & (baselines.task_type == latest_task.task_type)
        & (baselines.weather_bucket == bucket)
    ]

    if match.empty:
        return {"grouped": None, "note": "insufficient history to compute signals"}

    row = match.iloc[0]
    signals = {
        "idle_up": bool(latest_telemetry.idling_time_min > row.idle_mean + row.idle_std),
        "cycle_time_up": bool(latest_telemetry.idling_time_min > row.idle_mean * 1.3),
        "load_up": bool(latest_telemetry.load_cycles < row.cycles_mean - row.cycles_std),
        "fuel_up": bool(latest_telemetry.fuel_used_l > 6.0),
        "speed_down": False,
    }

    grouped = group_correlated_alerts(signals)
    return {"grouped": grouped, "signals": signals, "task_id": latest_task.task_id}


# ---------- Next-Shift Handover Card (P1 #20) ----------

@app.get("/api/handover/{operator_id}")
def shift_handover(operator_id: str, db: Session = Depends(get_db)):
    """
    Summarizes an operator's most recent shift for whoever operates the same
    machine next: tasks completed, safety incidents, flagged anomalies, and
    idle-time trend -- genuinely computed from stored rows, not a template.
    """
    op = db.query(models.Operator).filter_by(operator_id=operator_id).first()
    if not op:
        raise HTTPException(404, "Operator not found")

    tasks = (
        db.query(models.Task)
        .filter_by(operator_id=operator_id)
        .order_by(models.Task.timestamp.desc())
        .limit(10)
        .all()
    )
    completed = [t for t in tasks if t.status == "Completed"]

    telemetry = (
        db.query(models.Telemetry)
        .filter(models.Telemetry.operator_id == operator_id, models.Telemetry.task_id.in_([t.task_id for t in tasks]))
        .order_by(models.Telemetry.timestamp.asc())
        .all()
    )
    incidents = (
        db.query(models.SafetyIncident)
        .filter_by(operator_id=operator_id)
        .order_by(models.SafetyIncident.timestamp.desc())
        .limit(5)
        .all()
    )

    # A task now has multiple telemetry readings (SRS realism fix), so
    # idle-time and seatbelt flags need to be reduced to a per-TASK basis
    # first: avg_idle from each task's final (cumulative) reading, and
    # seatbelt_flags counting distinct tasks with an unsafe moment anywhere
    # in them -- not raw readings, which would average down idle time and
    # inflate the flag count several-fold.
    final_idle_by_task = {}
    unsafe_task_ids = set()
    for t in telemetry:
        final_idle_by_task[t.task_id] = t.idling_time_min  # ascending order -> last write wins
        if t.seatbelt_status == "Unfastened":
            unsafe_task_ids.add(t.task_id)

    idle_values = list(final_idle_by_task.values())
    avg_idle = round(sum(idle_values) / len(idle_values), 1) if idle_values else None
    seatbelt_flags = len(unsafe_task_ids)
    machine = db.query(models.Machine).filter_by(machine_id=op.assigned_machine_id).first() if op.assigned_machine_id else None

    return {
        "operator": {"operator_id": op.operator_id, "name": op.name, "skill_level": op.skill_level},
        "machine": {"machine_id": machine.machine_id, "machine_type": machine.machine_type} if machine else None,
        "tasks_completed": len(completed),
        "tasks_reviewed": len(tasks),
        "avg_idle_time_min": avg_idle,
        "seatbelt_flags": seatbelt_flags,
        "recent_incidents": [
            {"type": i.type, "severity": i.severity, "status": i.status, "timestamp": i.timestamp.isoformat()}
            for i in incidents
        ],
        "note": (
            f"{seatbelt_flags} seatbelt compliance flag(s) this shift — brief next operator."
            if seatbelt_flags > 0
            else "No safety flags this shift."
        ),
        "notes": [
            {
                "id": n.id, "note_type": n.note_type, "category": n.category,
                "text": n.text, "task_id": n.task_id, "created_at": n.created_at.isoformat(),
            }
            for n in (
                db.query(models.OperatorNote)
                .filter_by(operator_id=operator_id)
                .order_by(models.OperatorNote.created_at.desc())
                .limit(10)
                .all()
            )
        ],
    }


# ---------- Operator notes: real operator input (issue reports + handover notes) ----------

@app.post("/api/notes")
def create_note(
    operator_id: str,
    note_type: str,
    text: str,
    task_id: Optional[str] = None,
    category: Optional[str] = None,
    db: Session = Depends(get_db),
):
    """
    The one thing missing across almost every screen: a place for the
    operator to actually type something. note_type is "issue" (a mid-task
    problem report, surfaced on Cockpit) or "handover" (a note for the next
    operator, surfaced on the Shift Handover screen). Both are real rows a
    person writes, not generated text -- and both show up wherever they're
    relevant, most recent first.
    """
    if note_type not in ("issue", "handover"):
        raise HTTPException(400, "note_type must be 'issue' or 'handover'")
    op = db.query(models.Operator).filter_by(operator_id=operator_id).first()
    if not op:
        raise HTTPException(404, "Operator not found")

    note = models.OperatorNote(
        operator_id=operator_id,
        task_id=task_id,
        machine_id=op.assigned_machine_id,
        note_type=note_type,
        category=category,
        text=text,
    )
    db.add(note)
    db.commit()
    return {
        "id": note.id, "note_type": note.note_type, "category": note.category,
        "text": note.text, "created_at": note.created_at.isoformat(),
    }


@app.get("/api/notes/{operator_id}")
def list_notes(operator_id: str, note_type: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(models.OperatorNote).filter_by(operator_id=operator_id)
    if note_type:
        q = q.filter_by(note_type=note_type)
    notes = q.order_by(models.OperatorNote.created_at.desc()).limit(20).all()
    return [
        {
            "id": n.id, "note_type": n.note_type, "category": n.category,
            "text": n.text, "task_id": n.task_id, "created_at": n.created_at.isoformat(),
        }
        for n in notes
    ]


# ---------- Training (FR-05, FR-13, §6 Action Cards) ----------

@app.get("/api/training/recommended/{operator_id}")
def recommended_training(operator_id: str, db: Session = Depends(get_db)):
    """
    §6 Action Cards / P1 #16: "3-step fix cards tied to the specific detected
    behavior" -- not just a skill-level filter.

    BUG FIX: this previously only filtered TrainingModule by skill_level
    (or NULL), so every Beginner got the same 5 generic modules regardless
    of what actually happened to them -- a operator with real seatbelt
    incidents and one who's never had an issue saw an identical list. This
    now looks at the operator's own recent history (safety incidents,
    idle-time pattern vs. peers, weather struggles, task-type mix) and
    ranks modules by real relevance to THAT operator, falling back to the
    skill-level filter only when no specific signal points anywhere.
    """
    op = db.query(models.Operator).filter_by(operator_id=operator_id).first()
    if not op:
        raise HTTPException(404, "Operator not found")

    all_modules = db.query(models.TrainingModule).filter(
        (models.TrainingModule.skill_level == op.skill_level) | (models.TrainingModule.skill_level.is_(None))
    ).all()
    by_title_key = {m.title: m for m in all_modules}

    # Signal 1: real safety incidents (seatbelt vs. proximity) in this
    # operator's history -> push the matching compliance module to the top.
    recent_incidents = (
        db.query(models.SafetyIncident)
        .filter_by(operator_id=operator_id)
        .order_by(models.SafetyIncident.timestamp.desc())
        .limit(20)
        .all()
    )
    seatbelt_incidents = sum(1 for i in recent_incidents if i.type == "Seatbelt")
    proximity_incidents = sum(1 for i in recent_incidents if i.type == "Proximity")

    # Signal 2: this operator's completed tasks + telemetry, to check idle
    # time vs. team average and how often they've operated in bad weather.
    completed_tasks = (
        db.query(models.Task)
        .filter_by(operator_id=operator_id, status="Completed")
        .order_by(models.Task.timestamp.desc())
        .limit(30)
        .all()
    )
    task_ids = [t.task_id for t in completed_tasks]
    telemetry = (
        db.query(models.Telemetry)
        .filter(models.Telemetry.task_id.in_(task_ids))
        .order_by(models.Telemetry.timestamp.asc())
        .all()
    ) if task_ids else []
    final_idle_by_task = {}
    for tel in telemetry:
        final_idle_by_task[tel.task_id] = tel.idling_time_min  # ascending -> last write = latest reading

    own_avg_idle = (sum(final_idle_by_task.values()) / len(final_idle_by_task)) if final_idle_by_task else None
    material_loading_count = sum(1 for t in completed_tasks if t.task_type == "Material Loading")
    bad_weather_count = sum(1 for t in completed_tasks if t.weather in ("Rainy", "Windy"))

    # Rank candidate modules by a relevance score computed from the signals
    # above, instead of returning the whole filtered list unordered.
    scored: list[tuple[float, models.TrainingModule]] = []

    if "Seatbelt Compliance" in by_title_key:
        score = seatbelt_incidents * 10  # a real incident is a strong, specific signal
        if score > 0:
            scored.append((score, by_title_key["Seatbelt Compliance"]))

    if "Proximity Safety Basics" in by_title_key:
        score = proximity_incidents * 10
        if score > 0:
            scored.append((score, by_title_key["Proximity Safety Basics"]))

    if "Efficient Idle Management" in by_title_key and own_avg_idle is not None:
        # Compare this operator's own avg idle to a flat realistic baseline
        # (matches the idle-time ranges the data generator produces) rather
        # than a hardcoded arbitrary number.
        baseline_idle = 25.0
        if own_avg_idle > baseline_idle:
            scored.append((own_avg_idle - baseline_idle, by_title_key["Efficient Idle Management"]))

    if "Wet-Weather Operating Adjustments" in by_title_key and bad_weather_count >= 3:
        scored.append((bad_weather_count, by_title_key["Wet-Weather Operating Adjustments"]))

    if "Material Loading Technique" in by_title_key and material_loading_count >= 3:
        scored.append((material_loading_count, by_title_key["Material Loading Technique"]))

    scored.sort(key=lambda pair: -pair[0])
    targeted_modules = [m for _, m in scored]

    # Fall back to the remaining skill-level-filtered modules (no duplicates)
    # so the response is never empty, but genuinely-targeted modules lead.
    targeted_ids = {m.training_id for m in targeted_modules}
    remaining = [m for m in all_modules if m.training_id not in targeted_ids]
    ordered = targeted_modules + remaining

    # Attach real completion state (TrainingProgress table existed but was
    # never read or written anywhere -- the training screen was pure
    # read-only). "why is this ranked first" reason string included too.
    progress_rows = {
        p.training_id: p
        for p in db.query(models.TrainingProgress).filter_by(operator_id=operator_id).all()
    }
    reason_by_id = {}
    if "Seatbelt Compliance" in by_title_key and seatbelt_incidents > 0:
        reason_by_id[by_title_key["Seatbelt Compliance"].training_id] = f"{seatbelt_incidents} seatbelt incident(s) in your recent history"
    if "Proximity Safety Basics" in by_title_key and proximity_incidents > 0:
        reason_by_id[by_title_key["Proximity Safety Basics"].training_id] = f"{proximity_incidents} proximity incident(s) in your recent history"
    if "Efficient Idle Management" in by_title_key and own_avg_idle is not None and own_avg_idle > 25.0:
        reason_by_id[by_title_key["Efficient Idle Management"].training_id] = f"Your avg idle time ({own_avg_idle:.1f} min) is above the {25.0:.0f} min baseline"
    if "Wet-Weather Operating Adjustments" in by_title_key and bad_weather_count >= 3:
        reason_by_id[by_title_key["Wet-Weather Operating Adjustments"].training_id] = f"{bad_weather_count} of your recent tasks were in bad weather"
    if "Material Loading Technique" in by_title_key and material_loading_count >= 3:
        reason_by_id[by_title_key["Material Loading Technique"].training_id] = f"{material_loading_count} of your recent tasks were Material Loading"

    return [
        {
            "training_id": m.training_id,
            "title": m.title,
            "task_type": m.task_type,
            "skill_level": m.skill_level,
            "duration_min": m.duration_min,
            "content": m.content,
            "why_recommended": reason_by_id.get(m.training_id, "Matches your skill level"),
            "status": progress_rows[m.training_id].status if m.training_id in progress_rows else "Not Started",
            "completed_at": (
                progress_rows[m.training_id].completed_at.isoformat()
                if m.training_id in progress_rows and progress_rows[m.training_id].completed_at
                else None
            ),
        }
        for m in ordered
    ]


@app.post("/api/training/{training_id}/complete")
def complete_training(training_id: str, operator_id: str, db: Session = Depends(get_db)):
    """Lets the operator actually mark a module done -- TrainingProgress
    existed in the schema but nothing ever wrote to it."""
    module = db.query(models.TrainingModule).filter_by(training_id=training_id).first()
    if not module:
        raise HTTPException(404, "Training module not found")

    progress = (
        db.query(models.TrainingProgress)
        .filter_by(operator_id=operator_id, training_id=training_id)
        .first()
    )
    if not progress:
        progress = models.TrainingProgress(operator_id=operator_id, training_id=training_id)
        db.add(progress)

    progress.status = "Completed"
    progress.completed_at = datetime.utcnow()
    db.commit()
    return {"training_id": training_id, "status": progress.status, "completed_at": progress.completed_at.isoformat()}


@app.get("/")
def root():
    return {"status": "CAT Operator Companion API running"}
