import sys
import os

# Ensure the 'src' folder is visible during testing
sys.path.append(os.path.dirname(__file__))

import greedy
import cpsat_solver

def assert_feasible(plan, tasks, resources):
    """
    Validates a plan against all task constraints:
    1. Dependencies: task start must be >= all dependency end times.
    2. Skills: assigned resource must have the required skill.
    3. Shift Windows: task must start and end within daily shift windows.
    4. Daily capacity: total hours assigned to a resource on a single day cannot exceed max_per_day.
    5. No Overlaps: no two tasks can overlap on the same resource.
    """
    assert len(plan) == len(tasks), f"Expected {len(tasks)} tasks scheduled, got {len(plan)}"

    T = {t["task_id"]: t for t in tasks}
    R = {r["res_id"]: r for r in resources}
    P = {p["task_id"]: p for p in plan}

    # 1. Dependency checks
    for tid, t in T.items():
        for d in t["deps"]:
            assert P[tid]["start"] >= P[d]["end"], (
                f"Dependency violation: Task {tid} started at {P[tid]['start']} "
                f"but dependency {d} finished at {P[d]['end']}."
            )

    # 2. Skill checks
    for p in plan:
        tid = p["task_id"]
        rid = p["res_id"]
        assert T[tid]["skill"] in R[rid]["skills"], (
            f"Skill mismatch: Task {tid} requires {T[tid]['skill']} "
            f"but resource {rid} only has skills {R[rid]['skills']}."
        )

    # 3. Shift Window checks
    for p in plan:
        rid = p["res_id"]
        start_time = p["start"]
        end_time = p["end"]
        shift_start = R[rid]["start"]
        shift_end = R[rid]["end"]

        # Find the day index by dividing start time by 24
        day = start_time // 24
        day_offset = day * 24

        # Validate bounds
        assert start_time >= shift_start + day_offset, (
            f"Shift start violation: Task {p['task_id']} scheduled on resource {rid} "
            f"starts at {start_time} but daily shift starts at {shift_start + day_offset}."
        )
        assert end_time <= shift_end + day_offset, (
            f"Shift end violation: Task {p['task_id']} scheduled on resource {rid} "
            f"ends at {end_time} but daily shift ends at {shift_end + day_offset}."
        )

    # 4. Daily Capacity checks
    # Group tasks assigned to resource rid on day d
    daily_durations = {}
    for p in plan:
        rid = p["res_id"]
        day = p["start"] // 24
        dur = p["end"] - p["start"]
        daily_durations[(rid, day)] = daily_durations.get((rid, day), 0) + dur

    for (rid, day), dur_sum in daily_durations.items():
        max_h = R[rid]["max_per_day"]
        assert dur_sum <= max_h, (
            f"Capacity violation: Resource {rid} worked {dur_sum} hours on day {day}, "
            f"which exceeds the daily capacity limit of {max_h} hours."
        )

    # 5. Overlap checks
    # Sort task allocations per resource by start time
    resource_allocations = {}
    for p in plan:
        rid = p["res_id"]
        if rid not in resource_allocations:
            resource_allocations[rid] = []
        resource_allocations[rid].append(p)

    for rid, allocs in resource_allocations.items():
        sorted_allocs = sorted(allocs, key=lambda x: x["start"])
        for i in range(len(sorted_allocs) - 1):
            curr_task = sorted_allocs[i]
            next_task = sorted_allocs[i+1]
            assert curr_task["end"] <= next_task["start"], (
                f"Overlap detected on resource {rid}: Task {curr_task['task_id']} "
                f"ends at {curr_task['end']} but next task {next_task['task_id']} "
                f"starts at {next_task['start']}."
            )

def test_greedy_feasible():
    tasks = greedy.load_tasks()
    resources = greedy.load_resources()
    plan = greedy.greedy_schedule(tasks, resources, horizon=72)
    assert_feasible(plan, tasks, resources)

def test_cpsat_feasible():
    tasks, resources = cpsat_solver.read_csvs()
    status, plan = cpsat_solver.solve_cpsat(tasks, resources, horizon=72, objective="lateness")
    # OR-Tools SAT Solver: 2 is FEASIBLE, 4 is OPTIMAL
    assert status in (2, 4), "Solver failed to find a valid solution"
    assert_feasible(plan, tasks, resources)
