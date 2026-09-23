"""Seed the SQLite DB from the synthetic data generator."""
from app.database import Base, engine, SessionLocal
from app.models.models import Operator, Machine, Task, Telemetry, TrainingModule, SafetyIncident
from app.services.data_generator import generate_dataset


TRAINING_MODULES = [
    # --- Safety / compliance (apply across task types) ---
    {"training_id": "TR001", "title": "Proximity Safety Basics", "task_type": "Earth Excavation",
     "skill_level": "Beginner", "duration_min": 3,
     "content": "Step 1: Scan surroundings before starting.\nStep 2: Maintain safe distance from personnel.\nStep 3: Stop immediately if someone enters your zone."},
    {"training_id": "TR003", "title": "Seatbelt Compliance", "task_type": None,
     "skill_level": None, "duration_min": 2,
     "content": "Step 1: Fasten seatbelt before engine start.\nStep 2: Keep it fastened for the full operating duration.\nStep 3: Report any faulty buckle immediately."},
    {"training_id": "TR006", "title": "Proximity Safety — Confined Sites", "task_type": "Trenching",
     "skill_level": "Intermediate", "duration_min": 4,
     "content": "Step 1: Establish a spotter for blind-side swings in tight trenches.\nStep 2: Sound horn before any swing near the trench edge.\nStep 3: Never operate with personnel inside the trench during active digging."},
    {"training_id": "TR007", "title": "Proximity Safety — Demolition Sites", "task_type": "Demolition",
     "skill_level": "Beginner", "duration_min": 4,
     "content": "Step 1: Confirm exclusion zone radius before the first strike.\nStep 2: Re-check the zone after every structural collapse — debris shifts the safe boundary.\nStep 3: Halt work if the exclusion zone is breached, don't just slow down."},
    {"training_id": "TR008", "title": "Pre-Shift Seatbelt & Restraint Check", "task_type": None,
     "skill_level": "Beginner", "duration_min": 2,
     "content": "Step 1: Inspect buckle and webbing for wear before engine start, not after.\nStep 2: Adjust restraint tension for your seating position, not the previous operator's.\nStep 3: A restraint that doesn't click firmly is a stop-work item, not a note-for-later."},

    # --- Idle / efficiency ---
    {"training_id": "TR002", "title": "Efficient Idle Management", "task_type": None,
     "skill_level": None, "duration_min": 4,
     "content": "Step 1: Anticipate the next load cycle instead of idling.\nStep 2: Shut down briefly during long waits.\nStep 3: Track your idle time trend over shifts."},
    {"training_id": "TR009", "title": "Idle Reduction During Repositioning", "task_type": None,
     "skill_level": "Intermediate", "duration_min": 3,
     "content": "Step 1: Plan your next position before finishing the current cycle, not after.\nStep 2: Combine small repositioning moves into one longer move where possible.\nStep 3: Idle during repositioning is the single largest recoverable time loss in your recent tasks."},
    {"training_id": "TR010", "title": "Cycle Time Consistency", "task_type": None,
     "skill_level": "Expert", "duration_min": 5,
     "content": "Step 1: Compare your own cycle-to-cycle variance, not just the average.\nStep 2: A consistent 55s cycle beats an inconsistent mix of 40s and 70s cycles for scheduling accuracy.\nStep 3: Flag any single cycle that's 2x your median — it's usually a real event worth logging, not noise."},

    # --- Task-type specific technique ---
    {"training_id": "TR004", "title": "Material Loading Technique", "task_type": "Material Loading",
     "skill_level": "Beginner", "duration_min": 5,
     "content": "Step 1: Approach the pile at the correct angle.\nStep 2: Fill bucket in smooth passes, not aggressive digs.\nStep 3: Keep swing speed consistent between cycles."},
    {"training_id": "TR011", "title": "Material Loading — Truck Positioning", "task_type": "Material Loading",
     "skill_level": "Intermediate", "duration_min": 4,
     "content": "Step 1: Position the haul truck to minimize your swing angle, not the truck's convenience.\nStep 2: Load in 3 balanced passes rather than 2 heavy ones — reduces spillage and re-work.\nStep 3: Signal the truck driver before final pass, not after bucket is already swinging."},
    {"training_id": "TR012", "title": "Earth Excavation — Trench Wall Stability", "task_type": "Earth Excavation",
     "skill_level": "Intermediate", "duration_min": 5,
     "content": "Step 1: Read soil type before setting your dig angle — sandy soil needs a shallower slope than clay.\nStep 2: Watch for tension cracks at the trench edge; they predict wall failure before it happens.\nStep 3: Stop and reassess if spoil pile is placed too close to the trench edge."},
    {"training_id": "TR013", "title": "Grading — Achieving Flat Tolerance", "task_type": "Grading",
     "skill_level": "Beginner", "duration_min": 4,
     "content": "Step 1: Work from your grade stakes outward, not randomly across the site.\nStep 2: Make final passes at reduced blade depth for tolerance, not full-depth passes.\nStep 3: Re-check grade every 3rd pass — drift compounds if uncorrected."},
    {"training_id": "TR014", "title": "Grading — Slope and Drainage Awareness", "task_type": "Grading",
     "skill_level": "Expert", "duration_min": 5,
     "content": "Step 1: Confirm the design drainage direction before grading, not after the pad is flat.\nStep 2: A pad graded dead-flat without fall will pond water — this is a common and costly rework cause.\nStep 3: Cross-check slope percentage every 20m run against the plan, not just at the endpoints."},
    {"training_id": "TR015", "title": "Trenching — Utility Line Awareness", "task_type": "Trenching",
     "skill_level": "Beginner", "duration_min": 4,
     "content": "Step 1: Confirm utility locate markings are current before the first cut, not assumed from memory.\nStep 2: Hand-dig or use a spotter within 1m of any marked utility line.\nStep 3: Treat an unmarked but suspicious line (color, depth, material) as live until proven otherwise."},
    {"training_id": "TR016", "title": "Demolition — Structural Sequencing", "task_type": "Demolition",
     "skill_level": "Expert", "duration_min": 6,
     "content": "Step 1: Confirm the demolition sequence matches the structural engineer's plan before the first strike.\nStep 2: Never remove a lower structural element while an upper one is still load-bearing.\nStep 3: Reassess stability after every major section comes down — the plan assumed the PREVIOUS state, not the current one."},

    # --- Weather / conditions ---
    {"training_id": "TR005", "title": "Wet-Weather Operating Adjustments", "task_type": None,
     "skill_level": None, "duration_min": 3,
     "content": "Step 1: Reduce travel speed on wet or soft ground.\nStep 2: Allow extra clearance during turns.\nStep 3: Expect longer cycle times and plan accordingly."},
    {"training_id": "TR017", "title": "High-Wind Operating Limits", "task_type": None,
     "skill_level": "Intermediate", "duration_min": 3,
     "content": "Step 1: Know your machine's rated wind limit for boom/attachment work, not a general rule of thumb.\nStep 2: Reduce lift height and load in gusty conditions even below the hard limit.\nStep 3: Secure or lower attachments during breaks — wind risk doesn't pause when you do."},
    {"training_id": "TR018", "title": "Low-Visibility & Dust Management", "task_type": None,
     "skill_level": "Beginner", "duration_min": 3,
     "content": "Step 1: Use water suppression or reduce speed when dust cuts visibility below safe spotting distance.\nStep 2: Increase horn signaling frequency in low-visibility conditions.\nStep 3: If you can't see your spotter, stop — don't operate on their last known position."},

    # --- Machine care / condition awareness ---
    {"training_id": "TR019", "title": "Fuel-Efficient Operating Habits", "task_type": None,
     "skill_level": None, "duration_min": 4,
     "content": "Step 1: Match engine RPM to the task, not a fixed high setting out of habit.\nStep 2: Avoid unnecessary full-throttle repositioning moves.\nStep 3: Your fuel-per-cycle trend is a leading indicator of both cost and operating style."},
    {"training_id": "TR020", "title": "Reading Machine Wear Signs Early", "task_type": None,
     "skill_level": "Expert", "duration_min": 5,
     "content": "Step 1: Unusual vibration or sound during a cycle is data, not background noise — log it.\nStep 2: A gradual increase in cycle time on familiar terrain can mean hydraulic wear, not just a harder day.\nStep 3: Flagging a quirk early prevents it from becoming the next operator's mystery."},
]


def seed():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        data = generate_dataset(n_operators=8, n_machines=4, n_tasks=1000)

        for op in data["operators"]:
            db.add(Operator(**op))
        for m in data["machines"]:
            db.add(Machine(**m))
        db.commit()

        for t in data["tasks"]:
            db.add(Task(**t))
        db.commit()

        for tel in data["telemetry"]:
            db.add(Telemetry(**tel))
        db.commit()

        for tm in TRAINING_MODULES:
            db.add(TrainingModule(**tm))
        db.commit()

        # Recommendations are no longer seeded as static rows -- the Next
        # Best Action dispatcher (app/services/dispatcher.py) computes them
        # live on every dashboard load from current safety/anomaly/telemetry
        # state, so a seeded row would just go stale the moment a task
        # completes. The Recommendation table stays in the schema for any
        # future audit-trail use, just unused by seed.

        # FR-07: every safety alert writes an incident row. This backfills
        # SafetyIncident rows for every seeded telemetry row that already
        # has safety_alert_triggered="Yes", so incident history exists from
        # the start rather than only appearing after a live demo trigger.
        incident_count = 0
        for tel in data["telemetry"]:
            if tel["safety_alert_triggered"] != "Yes":
                continue
            db.add(SafetyIncident(
                operator_id=tel["operator_id"],
                machine_id=tel["machine_id"],
                task_id=tel["task_id"],
                timestamp=tel["timestamp"],
                type="Seatbelt" if tel["seatbelt_status"] == "Unfastened" else "Other",
                severity="High" if tel["seatbelt_status"] == "Unfastened" else "Medium",
                response="Auto-logged from telemetry safety_alert_triggered flag",
                status="Closed",  # historical seed data -- already resolved
            ))
            incident_count += 1
        db.commit()

        print(f"Seeded {len(data['operators'])} operators, {len(data['machines'])} machines, "
              f"{len(data['tasks'])} tasks, {len(data['telemetry'])} telemetry rows, "
              f"{len(TRAINING_MODULES)} training modules, {incident_count} safety incidents.")
    finally:
        db.close()


if __name__ == "__main__":
    seed()
