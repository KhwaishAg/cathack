"""
SQLAlchemy models matching the official Caterpillar Tech Challenge sample schemas
(see SRS §7 Data Model). Field names mirror the given telemetry/task columns exactly
so demo data lines up 1:1 with what judges were shown.
"""
from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey, Boolean
from sqlalchemy.orm import relationship
from datetime import datetime

from app.database import Base


class Operator(Base):
    __tablename__ = "operators"

    operator_id = Column(String, primary_key=True)  # e.g. OP1001
    name = Column(String, nullable=False)
    skill_level = Column(String, nullable=False)  # Beginner / Intermediate / Expert
    assigned_machine_id = Column(String, ForeignKey("machines.machine_id"), nullable=True)

    # Rolling performance scores (0-100), updated as tasks/incidents accrue
    safety_score = Column(Float, default=100.0)
    efficiency_score = Column(Float, default=100.0)
    consistency_score = Column(Float, default=100.0)

    tasks = relationship("Task", back_populates="operator")
    incidents = relationship("SafetyIncident", back_populates="operator")


class Machine(Base):
    __tablename__ = "machines"

    machine_id = Column(String, primary_key=True)  # e.g. EXC001
    machine_type = Column(String, nullable=False)  # Excavator, Loader, etc.
    machine_age_yrs = Column(Float, nullable=False)
    status = Column(String, default="Operating")  # Operating / Idle / Maintenance


class Task(Base):
    __tablename__ = "tasks"

    task_id = Column(String, primary_key=True)  # e.g. T001
    task_type = Column(String, nullable=False)
    weather = Column(String, nullable=False)  # Sunny / Rainy / Cloudy / Windy
    operator_skill = Column(String, nullable=False)  # snapshot at task time
    machine_age_yrs = Column(Float, nullable=False)
    estimated_time_min = Column(Float, nullable=False)
    actual_time_min = Column(Float, nullable=True)  # filled on completion
    live_eta_min = Column(Float, nullable=True)  # updates while in progress

    operator_id = Column(String, ForeignKey("operators.operator_id"))
    machine_id = Column(String, ForeignKey("machines.machine_id"))
    timestamp = Column(DateTime, default=datetime.utcnow)
    status = Column(String, default="Not Started")  # Not Started / In Progress / Completed
    started_at = Column(DateTime, nullable=True)  # set when operator taps "Start" -- lets
    # "Complete" compute a real elapsed actual_time_min instead of leaving it null.

    operator = relationship("Operator", back_populates="tasks")


class Telemetry(Base):
    __tablename__ = "telemetry"

    id = Column(Integer, primary_key=True, autoincrement=True)
    timestamp = Column(DateTime, default=datetime.utcnow)
    machine_id = Column(String, ForeignKey("machines.machine_id"))
    operator_id = Column(String, ForeignKey("operators.operator_id"))
    task_id = Column(String, ForeignKey("tasks.task_id"), nullable=True)

    engine_hours = Column(Float, nullable=False)
    fuel_used_l = Column(Float, nullable=False)
    load_cycles = Column(Integer, nullable=False)
    idling_time_min = Column(Float, nullable=False)
    seatbelt_status = Column(String, nullable=False)  # Fastened / Unfastened
    safety_alert_triggered = Column(String, default="No")  # Yes / No


class SafetyIncident(Base):
    __tablename__ = "safety_incidents"

    incident_id = Column(Integer, primary_key=True, autoincrement=True)
    operator_id = Column(String, ForeignKey("operators.operator_id"))
    machine_id = Column(String, ForeignKey("machines.machine_id"))
    task_id = Column(String, ForeignKey("tasks.task_id"), nullable=True)
    timestamp = Column(DateTime, default=datetime.utcnow)
    type = Column(String, nullable=False)  # Seatbelt / Proximity / Other
    severity = Column(String, nullable=False)  # Low / Medium / High
    response = Column(String, nullable=True)
    status = Column(String, default="Open")  # Open / Resolved

    operator = relationship("Operator", back_populates="incidents")


class TrainingModule(Base):
    __tablename__ = "training_modules"

    training_id = Column(String, primary_key=True)
    title = Column(String, nullable=False)
    task_type = Column(String, nullable=True)
    skill_level = Column(String, nullable=True)
    duration_min = Column(Integer, nullable=False)
    content = Column(String, nullable=False)  # short text / action-card steps


class TrainingProgress(Base):
    __tablename__ = "training_progress"

    id = Column(Integer, primary_key=True, autoincrement=True)
    operator_id = Column(String, ForeignKey("operators.operator_id"))
    training_id = Column(String, ForeignKey("training_modules.training_id"))
    status = Column(String, default="Not Started")
    completed_at = Column(DateTime, nullable=True)


class Recommendation(Base):
    __tablename__ = "recommendations"

    recommendation_id = Column(Integer, primary_key=True, autoincrement=True)
    operator_id = Column(String, ForeignKey("operators.operator_id"))
    task_id = Column(String, ForeignKey("tasks.task_id"), nullable=True)
    category = Column(String, nullable=False)  # Safety / Productivity / Training
    reason = Column(String, nullable=False)
    action = Column(String, nullable=False)
    priority = Column(Integer, default=5)  # lower = higher priority
    created_at = Column(DateTime, default=datetime.utcnow)


class OperatorNote(Base):
    """
    Free-text notes an operator actually types themselves -- either a
    mid-task issue report ("hit debris, had to reroute") or a shift-handover
    note for the next operator. This is the real input surface the app was
    missing: everything else in the app is either seeded data or computed
    numbers, but a real operator sitting in the cab needs a way to tell the
    system something it has no other way of knowing.
    """
    __tablename__ = "operator_notes"

    id = Column(Integer, primary_key=True, autoincrement=True)
    operator_id = Column(String, ForeignKey("operators.operator_id"))
    task_id = Column(String, ForeignKey("tasks.task_id"), nullable=True)
    machine_id = Column(String, ForeignKey("machines.machine_id"), nullable=True)
    note_type = Column(String, nullable=False)  # "issue" | "handover"
    category = Column(String, nullable=True)  # e.g. "Delay", "Mechanical", "Site condition" (issue notes only)
    text = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class AnomalyFeedback(Base):
    """FR-09a: human-in-the-loop anomaly feedback, so an explained pattern
    doesn't fire as a false alarm again for the same operator/task/condition."""
    __tablename__ = "anomaly_feedback"

    id = Column(Integer, primary_key=True, autoincrement=True)
    operator_id = Column(String, ForeignKey("operators.operator_id"))
    task_type = Column(String, nullable=False)
    condition_key = Column(String, nullable=False)  # e.g. "weather=Rainy,signal=idle_high"
    reason = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
