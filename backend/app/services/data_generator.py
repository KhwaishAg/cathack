"""
Synthetic data generator (SRS §9, §11 P0-item #2).

Critical design constraint from the SRS: variables must be MEANINGFULLY
CORRELATED, not random — otherwise the ETA model and anomaly detector have
nothing real to learn, and "weather-aware" / "context-aware" becomes a claim
we can't back up live. This generator builds in the same kind of relationships
visible in Caterpillar's own sample rows:
  - Rainy/Windy tasks run longer than estimated (T002, T005 in the sample)
  - Sunny/Cloudy expert-operated tasks tend to finish close to or under estimate
  - Unfastened seatbelt + low load cycles + high idle cluster together
    (exactly what the sample telemetry rows 2 and 4 show)
"""
import random
from datetime import datetime, timedelta

TASK_TYPES = ["Earth Excavation", "Trenching", "Material Loading", "Grading", "Demolition"]
WEATHERS = ["Sunny", "Rainy", "Cloudy", "Windy"]
SKILL_LEVELS = ["Beginner", "Intermediate", "Expert"]

# Weather bucket: Good (Sunny/Cloudy) vs Bad (Rainy/Windy) — SRS §8 Weather-Aware Context
BAD_WEATHER = {"Rainy", "Windy"}

# Base expected duration per task type (minutes), matching the rough scale of the sample data
BASE_DURATION = {
    "Earth Excavation": 58,
    "Trenching": 46,
    "Material Loading": 32,
    "Grading": 35,
    "Demolition": 92,
}

SKILL_MULTIPLIER = {"Beginner": 1.30, "Intermediate": 1.10, "Expert": 0.95}
WEATHER_MULTIPLIER = {"Sunny": 1.00, "Cloudy": 1.03, "Rainy": 1.18, "Windy": 1.15}


def _rand_gauss_clamped(mean, stdev, lo, hi):
    v = random.gauss(mean, stdev)
    return max(lo, min(hi, v))


def generate_operators(n=8):
    """Mix of skill levels, matching sample data's Beginner/Intermediate/Expert."""
    operators = []
    for i in range(1, n + 1):
        skill = random.choices(SKILL_LEVELS, weights=[0.3, 0.4, 0.3])[0]
        operators.append({
            "operator_id": f"OP{1000 + i}",
            "name": f"Operator {i}",
            "skill_level": skill,
        })
    return operators


def generate_machines(n=4):
    types = ["Excavator", "Loader", "Grader", "Dozer"]
    machines = []
    for i in range(1, n + 1):
        age_yrs = round(random.uniform(1, 8), 1)
        # A machine's engine-hour odometer only ever goes up. Real fleet
        # equipment runs roughly 1000-2000 hrs/yr depending on utilization,
        # so start each machine's counter at a baseline consistent with its
        # age rather than picking an unrelated random number.
        starting_engine_hours = round(age_yrs * random.uniform(900, 1600), 1)
        machines.append({
            "machine_id": f"EXC00{i}" if i == 1 else f"MCH00{i}",
            "machine_type": random.choice(types),
            "machine_age_yrs": age_yrs,
            "_engine_hours": starting_engine_hours,  # internal running odometer, not persisted as-is
        })
    return machines


READING_INTERVAL_MIN = 5  # a telemetry reading roughly every 5 minutes of task time


def generate_task_and_telemetry(operator, machine, task_index, base_time):
    """
    Generates one Task row + a SEQUENCE of correlated Telemetry readings across
    its duration, following the official schema exactly.

    Earlier version emitted exactly one telemetry row per task (one 60-min
    task -> a single idle/cycles/fuel snapshot). That's unrealistic and starves
    the anomaly detector: real machine telemetry is polled continuously, so a
    task's readings should show its condition evolving minute to minute --
    idle time drifting, load cycles accumulating, fuel and engine hours
    climbing steadily, with an occasional mid-task spike (not every reading
    generated from the same distribution and copy-pasted).
    """
    task_type = random.choice(TASK_TYPES)
    weather = random.choices(WEATHERS, weights=[0.4, 0.2, 0.25, 0.15])[0]
    skill = operator["skill_level"]

    base = BASE_DURATION[task_type]
    estimated = round(base * random.uniform(0.95, 1.05))

    skill_mult = SKILL_MULTIPLIER[skill]
    weather_mult = WEATHER_MULTIPLIER[weather]

    # actual time = base * skill effect * weather effect * noise
    #
    # REALISM FIX: the original noise band (uniform 0.92-1.08, i.e. +/-8%)
    # left only ~4-8% irreducible variance per (task_type, weather, skill)
    # cell, which is why the ETA model was scoring an unrealistic R^2=0.984 --
    # that ceiling was a property of how clean this synthetic data was, not
    # evidence the model would perform that well on real telemetry. Real
    # machine operation has messier variance: terrain micro-conditions,
    # operator fatigue within a shift, mechanical wear, sensor noise, none of
    # which are modeled by 4 clean features. Widened to two independent noise
    # sources so the ceiling is more honest (targeting CV R^2 ~0.8):
    #   - a wider multiplicative noise band (+/-22% instead of +/-8%)
    #   - a small additive gaussian jitter on top (unmodeled site variance),
    #     clamped so it can't push duration negative or absurd
    multiplicative_noise = random.uniform(0.72, 1.28)
    additive_jitter = _rand_gauss_clamped(0, base * 0.11, -base * 0.28, base * 0.28)
    actual = round(base * skill_mult * weather_mult * multiplicative_noise + additive_jitter)
    actual = max(actual, READING_INTERVAL_MIN)  # guard tiny/negative tasks

    task_id = f"T{task_index:04d}"
    task_start = base_time + timedelta(hours=task_index * 2)

    task = {
        "task_id": task_id,
        "task_type": task_type,
        "weather": weather,
        "operator_skill": skill,
        "machine_age_yrs": machine["machine_age_yrs"],
        "estimated_time_min": estimated,
        "actual_time_min": actual,
        "operator_id": operator["operator_id"],
        "machine_id": machine["machine_id"],
        "timestamp": task_start,
        "status": "Completed",
    }

    # --- Evolving telemetry across the task's duration ---
    is_bad_weather = weather in BAD_WEATHER
    skill_idle_base = {"Beginner": 28, "Intermediate": 18, "Expert": 12}[skill]

    # Per-reading idle-time mean (this task's overall idle "tendency"), which
    # each individual reading then wobbles around -- so the trend is real,
    # but no two readings in the task are identical.
    idle_mean_per_reading = skill_idle_base / 6.0 + (2.5 if is_bad_weather else 0)  # per ~5-min window

    n_readings = max(3, min(15, round(actual / READING_INTERVAL_MIN)))

    # A small fraction of tasks get one genuine mid-task anomaly spike
    # (unsafe pattern), rather than a per-task coin flip applied uniformly to
    # every reading -- mirrors a real transient event (e.g. one bad stretch),
    # not a constant unsafe state for the whole task.
    has_mid_task_spike = random.random() < (0.12 if is_bad_weather else 0.05)
    spike_reading_idx = random.randint(1, n_readings - 1) if has_mid_task_spike and n_readings > 1 else None

    readings = []
    cumulative_load_cycles = 0
    cumulative_fuel = 0.0
    cumulative_idle = 0.0

    for r in range(n_readings):
        reading_time = task_start + timedelta(minutes=r * READING_INTERVAL_MIN)
        is_spike = (r == spike_reading_idx)

        # Idle time for this ~5-min window: normally a small wobble around
        # the task's tendency; a spike reading jumps well above it.
        if is_spike:
            window_idle = _rand_gauss_clamped(idle_mean_per_reading * 3.2, 1.5, idle_mean_per_reading * 2, 5.0)
        else:
            window_idle = _rand_gauss_clamped(idle_mean_per_reading, 1.2, 0.0, 5.0)
        cumulative_idle += window_idle

        # Load cycles accumulate through the task; a spike (idle/stall) window
        # produces few or zero new cycles instead of the usual steady trickle.
        base_cycles_per_reading = (1.6 - (0.5 if is_bad_weather else 0) - (0.3 if skill == "Beginner" else 0))
        if is_spike:
            new_cycles = int(_rand_gauss_clamped(0.3, 0.5, 0, 1))
        else:
            new_cycles = int(round(_rand_gauss_clamped(base_cycles_per_reading, 0.6, 0, 4)))
        cumulative_load_cycles += new_cycles

        # Fuel burns roughly continuously, a bit higher during active work
        # windows and during a stall/spike (engine idling but still burning).
        fuel_this_reading = _rand_gauss_clamped(
            0.35 + (0.1 if is_bad_weather else 0) + (0.15 if is_spike else 0), 0.08, 0.05, 0.9
        )
        cumulative_fuel = round(cumulative_fuel + fuel_this_reading, 2)

        # Engine hours: a real accumulating odometer, ticking up by this
        # reading's own window length converted to hours (never redrawn).
        machine["_engine_hours"] = round(machine["_engine_hours"] + READING_INTERVAL_MIN / 60.0, 2)

        # Seatbelt/safety correlation now fires on the SPECIFIC reading where
        # the unsafe pattern shows up (high idle + stalled cycles), not a
        # blanket flag for the whole task -- plus a small baseline random rate.
        unsafe_pattern = is_spike and window_idle > idle_mean_per_reading * 2.5 and new_cycles == 0
        seatbelt_unfastened = unsafe_pattern or random.random() < 0.015
        seatbelt_status = "Unfastened" if seatbelt_unfastened else "Fastened"
        safety_alert = "Yes" if seatbelt_unfastened else "No"

        readings.append({
            "timestamp": reading_time,
            "machine_id": machine["machine_id"],
            "operator_id": operator["operator_id"],
            "task_id": task_id,
            "engine_hours": machine["_engine_hours"],
            "fuel_used_l": cumulative_fuel,
            "load_cycles": cumulative_load_cycles,
            "idling_time_min": round(cumulative_idle),
            "seatbelt_status": seatbelt_status,
            "safety_alert_triggered": safety_alert,
        })

    return task, readings


def generate_dataset(n_operators=8, n_machines=4, n_tasks=1000, seed=42):
    random.seed(seed)
    operators = generate_operators(n_operators)
    machines = generate_machines(n_machines)

    # Assign each operator a machine round-robin, so the dashboard has
    # something to show in the "current machine" slot (P0 requirement).
    for idx, op in enumerate(operators):
        op["assigned_machine_id"] = machines[idx % len(machines)]["machine_id"]

    tasks, telemetry_rows = [], []
    base_time = datetime(2025, 5, 1, 8, 0)

    # Reserve each operator's two most recent tasks as "live" (queued) ones
    # instead of letting every generated task default to Completed -- so
    # completing one task in the demo still leaves a next one queued up,
    # rather than the dashboard going empty after a single "Complete" click.
    op_ids = [op["operator_id"] for op in operators]
    last_two_task_indices_per_op = {op_id: [] for op_id in op_ids}

    # Readings are kept grouped per task (by task list index) while building,
    # so a task later flipped to "live" can have its telemetry truncated to
    # only the readings that would exist so far -- an in-progress task hasn't
    # produced its full sequence yet, so its DB rows shouldn't pretend it has.
    readings_by_task_pos = []

    for i in range(1, n_tasks + 1):
        operator = random.choice(operators)
        machine = next(m for m in machines if m["machine_id"] == operator["assigned_machine_id"])
        task, readings = generate_task_and_telemetry(operator, machine, i, base_time)
        tasks.append(task)
        readings_by_task_pos.append(readings)
        idxs = last_two_task_indices_per_op[operator["operator_id"]]
        idxs.append(len(tasks) - 1)
        if len(idxs) > 2:
            idxs.pop(0)

    # Flip each operator's queued tasks to a live state: the earlier of the
    # two (if there are two) becomes "In Progress" so the demo has one task
    # actively running, and the most recent stays "Not Started" as the next
    # queued task -- so completing the in-progress one still leaves a task
    # for the dashboard to show immediately.
    for pos, (op_id, idxs) in enumerate(last_two_task_indices_per_op.items()):
        if not idxs:
            continue
        for task_pos in idxs:
            tasks[task_pos]["actual_time_min"] = None
        if len(idxs) == 2:
            tasks[idxs[0]]["status"] = "In Progress" if pos == 0 else "Not Started"
            tasks[idxs[1]]["status"] = "Not Started"
        else:
            tasks[idxs[0]]["status"] = "In Progress" if pos == 0 else "Not Started"

        for task_pos in idxs:
            status = tasks[task_pos]["status"]
            if status == "Not Started":
                readings_by_task_pos[task_pos] = []  # hasn't started -- no telemetry yet
            elif status == "In Progress":
                # Keep only the first half of readings -- it's part-way through.
                full = readings_by_task_pos[task_pos]
                readings_by_task_pos[task_pos] = full[: max(1, len(full) // 2)]

    for readings in readings_by_task_pos:
        telemetry_rows.extend(readings)

    # Strip the internal running-odometer field before returning -- it was
    # only a mutable accumulator used while generating telemetry and isn't
    # a real column on the Machine model.
    clean_machines = [{k: v for k, v in m.items() if not k.startswith("_")} for m in machines]

    return {
        "operators": operators,
        "machines": clean_machines,
        "tasks": tasks,
        "telemetry": telemetry_rows,
    }


if __name__ == "__main__":
    import json
    data = generate_dataset()
    print(f"Generated {len(data['operators'])} operators, {len(data['machines'])} machines, "
          f"{len(data['tasks'])} tasks, {len(data['telemetry'])} telemetry rows")
    print(json.dumps(data["tasks"][:3], default=str, indent=2))
    print(json.dumps(data["telemetry"][:3], default=str, indent=2))
