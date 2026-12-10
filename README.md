# CAT Operator Companion

A co-pilot for heavy-machinery operators on a construction site. It watches safety, predicts how long a task will take and explains why, notices when an operator's behaviour looks off for the conditions they're working in, and always tells them the single most useful thing to do next.

Built for a hackathon around a Caterpillar (CAT) operator-assistance problem, using the same fields as the sample data from the brief: task type, weather, operator skill, machine age, estimated vs actual time, idling time, load cycles, fuel and seatbelt status.

## The idea

Most operator dashboards throw a wall of numbers and alerts at someone who is busy driving a machine. This project does the opposite:

- **Safety is rule-based, never ML.** Safety logic has to be predictable and explainable, so it is a small deterministic function that always gives the same answer for the same inputs.
- **Predictions explain themselves.** An ETA is never just a number. The app says which factors pushed it up or down.
- **Context matters.** Rain, wind, skill level and task type change what "normal" looks like, so anomaly checks compare an operator against their own history in the same conditions.
- **One recommendation at a time.** Every signal (safety, anomaly, productivity) goes through one dispatcher that picks the single top-priority action.

## Features

### Safety engine
A pure rule-based function with three levels:

| Condition | Level |
|---|---|
| Person detected in the restricted zone while the machine is operating | RED (critical) |
| Seatbelt unfastened while the machine is operating | YELLOW (warning) |
| Anything else | GREEN |

Each result also returns the rule that fired, which powers a "safety logic map" so you can show exactly why an alert appeared. Safety events are logged as incidents (type, severity, response, open or resolved).

### ETA prediction with explanations
A gradient-boosting model predicts how long a task will take from task type, weather, operator skill and machine age. SHAP values turn that into a plain-language breakdown of the top factors behind the estimate.

- **What-if mode** lets you change the conditions (for example, rain instead of sun) and see the new estimate.
- `python -m app.ml.evaluate` runs a full evaluation: train fit, 5-fold cross-validation, the train/CV gap to check for overfitting, comparison against simple baselines (always predict the estimate, always predict the task-type average), and error broken down by task type and weather.

### Weather-aware anomaly detection
Baselines are built per operator, per task type and per weather bucket (Good: sunny or cloudy, Bad: rainy or windy). A reading is flagged when it is far from that operator's own normal (z-score), so a slow day in the rain doesn't trigger false alarms.

- **Anomaly Detective mode** shows the evidence (normal vs observed) before the verdict.
- **Human in the loop**: the operator can explain a flagged anomaly once, and it won't fire again for the same operator, task and weather.

### Next best action
Signals compete for one slot, in this priority order:

1. Active safety hazard
2. Confirmed anomaly on the current task
3. Productivity gap against peers (for example, idle time well above the team average)
4. Steady-state encouragement when nothing stands out

### Alert budget
Instead of one notification per deviation, correlated signals are grouped. For example, rising idle time and longer cycle time together become one "performance degradation" alert with a likely cause and one action.

### More screens
The frontend has 15 screens that all read from one shared data hook, so numbers never disagree between screens. They include:

- **Digital twin**: a running profile built from the operator's own task history (efficiency ratio and idle time per task)
- **Shadow expert**: compares the current task against what the model predicts an Expert would achieve in the same conditions
- **Site hazard map**: alert rate per site zone, built from distinct tasks and real telemetry
- **Shift handover**: a summary of the last shift for whoever takes the machine next (tasks, incidents, flagged anomalies, idle trend)
- **Training**: modules ranked by the operator's own history (safety incidents, idle pattern, weather struggles), not just their skill level
- **Notes**: issue and handover notes tied to tasks and machines
- **Offline mode**: a banner with last-synced time

### Live demo remote
A hidden floating panel lets a presenter trigger a safety hazard, an unfastened seatbelt, an idle-time spike or offline mode. The dashboard picks it up on its next poll (every 4 seconds), so the demo visibly reacts without websockets.

## Tech stack

| Layer | Tools |
|---|---|
| Backend | FastAPI, SQLAlchemy, SQLite, Pydantic |
| ML | scikit-learn (gradient boosting), SHAP, pandas, NumPy, joblib |
| Frontend | React 19, Vite, Tailwind CSS 4, React Router, Recharts, Axios, lucide-react |

## Run it

**Backend** (from the `backend` folder):

```bash
pip install -r requirements.txt
python -m app.seed                 # creates cat_operator.db with synthetic data
uvicorn app.main:app --reload      # http://localhost:8000, interactive docs at /docs
```

**Frontend** (from the `frontend` folder):

```bash
npm install
npm run dev
```

The frontend calls `http://localhost:8000` by default. Set `VITE_API_URL` to point somewhere else. Login is a mock operator picker, with no real authentication.

## Synthetic data

There is no real machine data here. `services/data_generator.py` creates 8 operators, 4 machines and 1,000 tasks, with deliberate correlations so the models have something real to learn:

- Rainy and windy tasks run longer than estimated
- Beginners are slower than experts, and experts often beat the estimate
- An unfastened seatbelt tends to appear with low load cycles and high idle time

Each task also gets several telemetry readings over its duration, with idle time, load cycles and fuel as running totals.

## API overview

| Area | Examples |
|---|---|
| Operators and tasks | `GET /api/operators`, `GET /api/operators/{id}/dashboard`, `POST /api/tasks/{id}/start`, `POST /api/tasks/{id}/complete` |
| Safety | `GET /api/safety/status`, `GET /api/safety/incidents`, `POST /api/safety/acknowledge` |
| Predictions | `POST /api/predict/eta`, `POST /api/predict/what-if` |
| Anomalies | `POST /api/anomaly/check`, `POST /api/anomaly/feedback` |
| Insights | `GET /api/digital-twin/{id}`, `GET /api/shadow-expert/{id}`, `GET /api/site/hazard-map`, `GET /api/alerts/grouped/{id}`, `GET /api/handover/{id}` |
| Training and notes | `GET /api/training/recommended/{id}`, `POST /api/training/{id}/complete`, `POST /api/notes` |
| Demo controls | `POST /api/demo/trigger-safety-hazard`, `.../trigger-seatbelt-unfastened`, `.../spike-idle-time`, `.../toggle-offline` |

Full list with request and response shapes at `/docs` once the backend is running.

## Project layout

```
backend/app/
  main.py        all API routes
  models/        database tables (operators, machines, tasks, telemetry, incidents, training, notes)
  schemas.py     request and response models
  seed.py        fills the database
  services/      safety_engine.py, dispatcher.py, data_generator.py
  ml/            eta_model.py, anomaly.py, evaluate.py, trained model file
frontend/src/
  pages/         Login, Shell (screen router), Dashboard
  components/    SafetyBanner, WhatIfSlider, AnomalyDetective, DigitalTwin, ShadowExpert,
                 SiteHazardMap, HandoverCard, ActionCard, GroupedAlertBanner,
                 OfflineBanner, DemoRemote
  hooks/         useOperatorData (shared polling hook)
  api/           API client
```

## Limitations

- Hackathon build: CORS is wide open and there is no real authentication
- All data is synthetic, so model accuracy says nothing about real machines
- Anomaly detection uses a simple per-context z-score because there wasn't enough data per operator for something heavier such as an Isolation Forest
