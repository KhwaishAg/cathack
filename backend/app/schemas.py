"""Pydantic response/request schemas for the API."""
from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class OperatorOut(BaseModel):
    operator_id: str
    name: str
    skill_level: str
    safety_score: float
    efficiency_score: float
    consistency_score: float

    class Config:
        from_attributes = True


class TaskOut(BaseModel):
    task_id: str
    task_type: str
    weather: str
    operator_skill: str
    estimated_time_min: float
    actual_time_min: Optional[float]
    live_eta_min: Optional[float]
    status: str
    operator_id: str
    machine_id: str

    class Config:
        from_attributes = True


class SafetyStatusOut(BaseModel):
    level: str
    reason: str
    rule_fired: Optional[str]


class PredictionRequest(BaseModel):
    task_type: str
    weather: str
    operator_skill: str
    machine_age_yrs: float


class WhatIfRequest(BaseModel):
    task_type: str
    weather: str
    operator_skill: str
    machine_age_yrs: float
    idle_reduction_pct: float = 0.0


class AnomalyCheckRequest(BaseModel):
    operator_id: str
    task_type: str
    weather: str
    observed_idle: float
    observed_cycles: float


class AnomalyFeedbackIn(BaseModel):
    operator_id: str
    task_type: str
    condition_key: str
    reason: str


class RecommendationOut(BaseModel):
    category: str
    reason: str
    action: str
    priority: int

    class Config:
        from_attributes = True
