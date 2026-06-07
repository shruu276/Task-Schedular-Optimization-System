import csv
import os
from collections import defaultdict, deque

def load_tasks(path=None):
    if path is None:
        # Default path relative to the execution root
        path = os.path.join("data", "tasks.csv")
    tasks = []
    if not os.path.exists(path):
        raise FileNotFoundError(f"Tasks file not found at: {path}")
    with open(path, mode="r", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            dep = [d for d in (row.get("depends_on") or "").split("|") if d]
            tasks.append({
                "task_id": row["task_id"],
                "dur": int(row["duration_h"]),
                "ddl": int(row["deadline_h"]),
                "prio": int(row["priority"]),
                "skill": row["skill"],
                "deps": dep
            })
    return tasks

def load_resources(path=None):
    if path is None:
        # Default path relative to the execution root
        path = os.path.join("data", "resources.csv")
    res = []
    if not os.path.exists(path):
        raise FileNotFoundError(f"Resources file not found at: {path}")
    with open(path, mode="r", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            res.append({
                "res_id": row["res_id"],
                "skills": set((row.get("skills") or "").split("|")),
                "start": int(row["shift_start_h"]),
                "end": int(row["shift_end_h"]),
                "max_per_day": int(row["max_hours_per_day"])
            })
    return res

def greedy_schedule(tasks, resources, horizon=48):
    """
    Greedy Scheduler:
    1. Computes a topological sorting of tasks based on their dependencies (Kahn's Algorithm).
    2. Uses a priority-based queue order: highest priority (larger value) first, breaking ties with earlier deadlines.
    3. Traverses tasks in order, assigning each task to the resource that can finish it the earliest.
    4. Respects daily working hours (shift windows) for each resource and shifts tasks to future days when they cannot fit.
    """
    # 1. Topological ordering respecting dependencies
    indeg = defaultdict(int)
    children = defaultdict(list)
    for t in tasks:
        # Initialize indegree
        if t["task_id"] not in indeg:
            indeg[t["task_id"]] = 0
        for d in t["deps"]:
            indeg[t["task_id"]] += 1
            children[d].append(t["task_id"])
            
    # Priority Queue/deque for elements with indegree = 0
    # Queue initial set
    Q = deque([t["task_id"] for t in tasks if indeg[t["task_id"]] == 0])
    lookup = {t["task_id"]: t for t in tasks}
    topo = []
    
    while Q:
        # Pick task using priority: higher priority first (descending), then earlier deadline (ascending)
        # Using a sorted list to simulate priority queue retrieval logic
        ids = sorted(list(Q), key=lambda x: (-lookup[x]["prio"], lookup[x]["ddl"]))
        u = ids[0]
        Q.remove(u)
        topo.append(u)
        for v in children[u]:
            indeg[v] -= 1
            if indeg[v] == 0:
                Q.append(v)
                
    # 2. Scheduling tasks sequentially onto resources
    # Keep track of cursor state for each resource:
    # 't': time cursor in hours (from t0 = 0)
    # 'day': day counter (0, 1, 2...)
    # 'daily_hours': hours used on the current day (to respect max_hours_per_day)
    res_state = {}
    for r in resources:
        res_state[r["res_id"]] = {
            "t": r["start"],         # Start at the shift start time on day 0
            "day": 0,
            "daily_hours_used": 0
        }
        
    plan = []
    earliest_end = {}

    def can_place(res, skill):
        return skill in res["skills"]

    for tid in topo:
        t = lookup[tid]
        # Wait until all dependencies are completed
        dep_end = max([earliest_end[d] for d in t["deps"]] or [0])
        best = None
        
        for r in resources:
            if not can_place(r, t["skill"]):
                continue
            
            rid = r["res_id"]
            # Start time candidate must be at least:
            # - the dependency finish time
            # - the resource's current time cursor
            # - the start of the resource's shift window on the current day
            day_offset = res_state[rid]["day"] * 24
            cur = max(res_state[rid]["t"], dep_end, r["start"] + day_offset)
            
            state_copy = {
                "t": res_state[rid]["t"],
                "day": res_state[rid]["day"],
                "daily_hours_used": res_state[rid]["daily_hours_used"]
            }
            
            # Shift scheduling window to future days if the task doesn't fit on the resource's current day
            # Conditions for fitting on a day:
            # 1. Fits within the shift window: cur + t["dur"] <= r["end"] + day_offset
            # 2. Fits within max daily capacity: daily_hours_used + t["dur"] <= r["max_per_day"]
            while True:
                day_offset = state_copy["day"] * 24
                cand_start = max(state_copy["t"], dep_end, r["start"] + day_offset)
                cand_end = cand_start + t["dur"]
                
                # Check shift end for the day
                shift_end = r["end"] + day_offset
                # Check max hours limit
                # If we start at cand_start, we must verify if daily_hours_used allows it.
                # If we changed days, daily_hours_used resets to 0.
                hours_used = state_copy["daily_hours_used"] if cand_start < r["end"] + day_offset - r["start"] + day_offset else 0
                
                if cand_end <= shift_end and hours_used + t["dur"] <= r["max_per_day"]:
                    # Feasible slot found on this day
                    lateness = max(0, cand_end - t["ddl"])
                    score = (lateness * 100) - (t["prio"] * 10)
                    cand = (score, cand_start, rid, state_copy["day"], hours_used + t["dur"])
                    if best is None or cand < best:
                        best = cand
                    break
                else:
                    # Move to the next day
                    state_copy["day"] += 1
                    state_copy["t"] = r["start"] + state_copy["day"] * 24
                    state_copy["daily_hours_used"] = 0
                    if state_copy["t"] > horizon:
                        break
                        
        if best is None:
            # If no resource has a feasible slot under the scheduling horizon, schedule at the absolute horizon limit or raise error
            raise RuntimeError(f"No feasible scheduling slot found for task {tid} within the horizon {horizon}")
            
        _, st, rid, chosen_day, new_daily_hours = best
        plan.append({
            "task_id": tid,
            "res_id": rid,
            "start": st,
            "end": st + t["dur"]
        })
        res_state[rid]["t"] = st + t["dur"]
        res_state[rid]["day"] = chosen_day
        res_state[rid]["daily_hours_used"] = new_daily_hours
        earliest_end[tid] = st + t["dur"]
        
    return plan
