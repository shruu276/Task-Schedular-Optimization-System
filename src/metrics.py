def kpis(plan, tasks):
    """
    Computes key performance indicators (KPIs) for a given scheduling plan:
    - Number of tasks processed
    - On-time percentage
    - Total lateness hours
    - Daily/total utilization per resource
    - Lists of completed vs missed tasks with details
    """
    if not plan:
        return {
            "tasks": 0,
            "on_time_pct": 0.0,
            "total_lateness_h": 0,
            "utilization_h": {},
            "missed_tasks": [],
            "completed_tasks": []
        }

    T = {t["task_id"]: t for t in tasks}
    late = 0
    ontime = 0
    util = {}
    missed_tasks = []
    completed_tasks = []

    for p in plan:
        tid = p["task_id"]
        t = T[tid]
        duration = p["end"] - p["start"]
        rid = p["res_id"]

        # Track utilization
        util[rid] = util.get(rid, 0) + duration

        # Track lateness
        lateness = max(0, p["end"] - t["ddl"])
        late += lateness

        task_detail = {
            "task_id": tid,
            "res_id": rid,
            "start": p["start"],
            "end": p["end"],
            "deadline": t["ddl"],
            "priority": t["prio"],
            "lateness": lateness
        }

        if lateness == 0:
            ontime += 1
            completed_tasks.append(task_detail)
        else:
            missed_tasks.append(task_detail)

    on_time_pct = round(100 * ontime / len(plan), 1)

    return {
        "tasks": len(plan),
        "on_time_pct": on_time_pct,
        "total_lateness_h": late,
        "utilization_h": util,
        "missed_tasks": missed_tasks,
        "completed_tasks": completed_tasks
    }
