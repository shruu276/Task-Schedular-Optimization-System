from ortools.sat.python import cp_model
import os
import greedy

def read_csvs(tasks_csv=None, resources_csv=None):
    if tasks_csv is None:
        tasks_csv = os.path.join("data", "tasks.csv")
    if resources_csv is None:
        resources_csv = os.path.join("data", "resources.csv")
    return greedy.load_tasks(tasks_csv), greedy.load_resources(resources_csv)

def solve_cpsat(tasks, resources, horizon=72, objective="lateness"):
    """
    CP-SAT Solver:
    - Forms a Constraint Programming model using Google OR-Tools.
    - Defines start, end, and interval variables for tasks.
    - Solves resource assignment using boolean variables x[task, resource].
    - Ensures no overlapping tasks are assigned to the same resource using m.AddNoOverlap.
    - Limits working windows and capacity limits per day using multi-day index variable mapping.
    - Implements objective optimization: 'lateness' (weighted lateness based on inverse priority),
      'makespan' (minimizing project duration), or 'hybrid' (weighted combination of both).
    """
    model = cp_model.CpModel()
    H = horizon
    max_days = (H // 24) + 1

    # Index tasks and resources
    T = {t["task_id"]: t for t in tasks}
    R = {r["res_id"]: r for r in resources}
    
    # Pre-calculate compatible resources per task
    compat_res = {}
    for tid, t in T.items():
        compat_res[tid] = [r["res_id"] for r in resources if t["skill"] in r["skills"]]
        if not compat_res[tid]:
            raise ValueError(f"Task {tid} requires skill '{t['skill']}' but no resource possesses it.")

    # 1. Decision Variables
    start = {tid: model.NewIntVar(0, H, f"start_{tid}") for tid in T}
    end = {tid: model.NewIntVar(0, H, f"end_{tid}") for tid in T}
    dur = {tid: T[tid]["dur"] for tid in T}
    
    # Task intervals
    itv = {tid: model.NewIntervalVar(start[tid], dur[tid], end[tid], f"itv_{tid}") for tid in T}

    # Resource assignment: x[tid, rid] is true if task tid is assigned to resource rid
    x = {}
    for tid in T:
        for rid in compat_res[tid]:
            x[(tid, rid)] = model.NewBoolVar(f"x_{tid}_{rid}")

    # Day-wise assignment details: day_vars[tid, rid, d] is true if task tid is on resource rid on day d
    day_vars = {}
    for tid in T:
        for rid in compat_res[tid]:
            for d in range(max_days):
                day_vars[(tid, rid, d)] = model.NewBoolVar(f"day_var_{tid}_{rid}_{d}")

    # 2. Constraints

    # (a) Each task is assigned to exactly one compatible resource
    for tid in T:
        model.Add(sum(x[(tid, rid)] for rid in compat_res[tid]) == 1)

    # (b) Link day-wise assignment to resource assignment
    for tid in T:
        for rid in compat_res[tid]:
            # The sum of day assignments for a resource must equal the resource assignment variable
            model.Add(sum(day_vars[(tid, rid, d)] for d in range(max_days)) == x[(tid, rid)])

    # (c) No overlapping tasks per resource
    for rid in R:
        r_intervals = []
        for tid in T:
            if rid in compat_res[tid]:
                # Create an optional interval active only if task tid is assigned to resource rid
                opt_itv = model.NewOptionalIntervalVar(
                    start[tid], dur[tid], end[tid], x[(tid, rid)], f"opt_itv_{tid}_{rid}"
                )
                r_intervals.append(opt_itv)
        model.AddNoOverlap(r_intervals)

    # (d) Precedence constraints: Task cannot start before its dependencies end
    for tid, t in T.items():
        for dep in t["deps"]:
            model.Add(start[tid] >= end[dep])

    # (e) Shift windows: If scheduled on resource rid on day d, it must start/end in shift window
    for (tid, rid, d), var in day_vars.items():
        day_offset = d * 24
        # Force start time and end time within daily shift bounds if active
        model.Add(start[tid] >= R[rid]["start"] + day_offset).OnlyEnforceIf(var)
        model.Add(end[tid] <= R[rid]["end"] + day_offset).OnlyEnforceIf(var)

    # (f) Daily hours capacity limit per resource: Total hours of tasks scheduled on rid on day d must not exceed max_per_day
    for rid in R:
        for d in range(max_days):
            daily_tasks = []
            for tid in T:
                if rid in compat_res[tid]:
                    daily_tasks.append((day_vars[(tid, rid, d)], T[tid]["dur"]))
            if daily_tasks:
                model.Add(sum(var * duration for var, duration in daily_tasks) <= R[rid]["max_per_day"])

    # 3. Objective Definition
    # Compute lateness for each task
    laten = {}
    for tid in T:
        laten[tid] = model.NewIntVar(0, H, f"late_{tid}")
        model.Add(laten[tid] >= end[tid] - T[tid]["ddl"])
        model.Add(laten[tid] >= 0)

    if objective == "lateness":
        # Weight lateness by priority. Priority is 1 to 5. Higher priority should penalize lateness more.
        # Weight = 10 * priority (so priority 5 is weighted 50, priority 1 is weighted 10)
        model.Minimize(sum(10 * T[tid]["prio"] * laten[tid] for tid in T))
    elif objective == "makespan":
        # Minimize the maximum end time of all tasks
        c_max = model.NewIntVar(0, H, "c_max")
        model.AddMaxEquality(c_max, [end[tid] for tid in T])
        model.Minimize(c_max)
    else:  # hybrid
        c_max = model.NewIntVar(0, H, "c_max")
        model.AddMaxEquality(c_max, [end[tid] for tid in T])
        model.Minimize(sum(10 * T[tid]["prio"] * laten[tid] for tid in T) + c_max)

    # 4. Solver Configuration & Invocation
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 10.0
    solver.parameters.num_search_workers = 8

    status = solver.Solve(model)

    res = []
    if status in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        for tid in T:
            # Determine which resource was chosen
            chosen_rid = None
            for rid in compat_res[tid]:
                if solver.Value(x[(tid, rid)]) == 1:
                    chosen_rid = rid
                    break
            res.append({
                "task_id": tid,
                "res_id": chosen_rid,
                "start": solver.Value(start[tid]),
                "end": solver.Value(end[tid])
            })
    else:
        # Fallback or empty result if solver fails to find a solution
        res = []

    return status, res
