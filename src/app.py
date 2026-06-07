import json
import os
import sqlite3
from typing import Dict, List, Any, Optional
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

import greedy
import cpsat_solver
import metrics

app = FastAPI(title="Task Scheduler Optimization API", version="1.0.0")

# Enable CORS for frontend integration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Adjust for production if necessary
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize SQLite database
DB_PATH = "sched.db"
def init_db():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS runs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            engine TEXT,
            horizon INTEGER,
            objective TEXT,
            plan TEXT,
            kpis TEXT
        )
    """)
    conn.commit()
    conn.close()

init_db()

# Pydantic Schemas
class SolveRequest(BaseModel):
    engine: str = "cpsat"  # "greedy" | "cpsat"
    horizon: int = 72
    objective: str = "lateness"  # "lateness" | "makespan" | "hybrid"

class TaskInputSchema(BaseModel):
    task_id: str
    duration_h: int
    deadline_h: int
    priority: int
    skill: str
    depends_on: Optional[str] = ""

class CapacityInputSchema(BaseModel):
    res_id: str
    shift_end_h: int

class WhatIfRequest(BaseModel):
    add_task: Optional[TaskInputSchema] = None
    change_capacity: Optional[CapacityInputSchema] = None
    engine: str = "cpsat"
    horizon: int = 72
    objective: str = "lateness"

@app.get("/")
def read_root():
    return {"message": "Task Scheduler Optimization API is running. Access /docs for API documentation."}

@app.post("/solve")
def solve_schedule(req: SolveRequest):
    try:
        tasks = greedy.load_tasks()
        resources = greedy.load_resources()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load dataset: {str(e)}")

    # Engine Selection
    if req.engine == "greedy":
        try:
            plan = greedy.greedy_schedule(tasks, resources, horizon=req.horizon)
            status_str = "FEASIBLE"
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Greedy schedule failed: {str(e)}")
    elif req.engine == "cpsat":
        try:
            status, plan = cpsat_solver.solve_cpsat(
                tasks, resources, horizon=req.horizon, objective=req.objective
            )
            # Match status to Google OR-Tools CP-SAT codes: 4 = OPTIMAL, 2 = FEASIBLE
            # We map it to a friendly string
            if status in (2, 4) and len(plan) > 0:
                status_str = "OPTIMAL" if status == 4 else "FEASIBLE"
            else:
                raise HTTPException(status_code=400, detail="CP-SAT solver could not find a feasible plan.")
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"CP-SAT solver error: {str(e)}")
    else:
        raise HTTPException(status_code=400, detail="Invalid scheduling engine. Choose 'greedy' or 'cpsat'.")

    # Evaluate KPIs
    summary = metrics.kpis(plan, tasks)

    # Log the run inside SQLite
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO runs (engine, horizon, objective, plan, kpis) VALUES (?, ?, ?, ?, ?)",
            (req.engine, req.horizon, req.objective, json.dumps(plan), json.dumps(summary))
        )
        conn.commit()
        conn.close()
    except Exception as e:
        print(f"Warning: Database logging failed: {e}")

    return {
        "status": status_str,
        "engine": req.engine,
        "horizon": req.horizon,
        "objective": req.objective,
        "plan": plan,
        "kpis": summary
    }

@app.post("/whatif")
def solve_whatif(req: WhatIfRequest):
    try:
        tasks = greedy.load_tasks()
        resources = greedy.load_resources()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load baseline dataset: {str(e)}")

    # 1. Apply changes from "add_task" if provided
    if req.add_task:
        deps_list = [d for d in (req.add_task.depends_on or "").split("|") if d]
        # Append to our in-memory tasks list
        tasks.append({
            "task_id": req.add_task.task_id,
            "dur": req.add_task.duration_h,
            "ddl": req.add_task.deadline_h,
            "prio": req.add_task.priority,
            "skill": req.add_task.skill,
            "deps": deps_list
        })

    # 2. Apply changes from "change_capacity" if provided
    if req.change_capacity:
        capacity_updated = False
        for r in resources:
            if r["res_id"] == req.change_capacity.res_id:
                r["end"] = req.change_capacity.shift_end_h
                capacity_updated = True
                break
        if not capacity_updated:
            raise HTTPException(
                status_code=400,
                detail=f"Resource ID '{req.change_capacity.res_id}' not found in database."
            )

    # 3. Solve the updated model
    if req.engine == "greedy":
        try:
            plan = greedy.greedy_schedule(tasks, resources, horizon=req.horizon)
            status_str = "FEASIBLE"
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Greedy solver failed under modified constraints: {str(e)}")
    elif req.engine == "cpsat":
        try:
            status, plan = cpsat_solver.solve_cpsat(
                tasks, resources, horizon=req.horizon, objective=req.objective
            )
            if status in (2, 4) and len(plan) > 0:
                status_str = "OPTIMAL" if status == 4 else "FEASIBLE"
            else:
                raise HTTPException(status_code=400, detail="CP-SAT solver could not find a feasible plan under modified constraints.")
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"CP-SAT solver error: {str(e)}")
    else:
         raise HTTPException(status_code=400, detail="Invalid scheduling engine.")

    # 4. Evaluate KPIs
    summary = metrics.kpis(plan, tasks)

    return {
        "status": status_str,
        "engine": req.engine,
        "horizon": req.horizon,
        "objective": req.objective,
        "plan": plan,
        "kpis": summary
    }

@app.get("/history")
def get_run_history():
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute("SELECT id, timestamp, engine, horizon, objective, kpis FROM runs ORDER BY timestamp DESC LIMIT 10")
        rows = cursor.fetchall()
        conn.close()

        history = []
        for r in rows:
            history.append({
                "id": r[0],
                "timestamp": r[1],
                "engine": r[2],
                "horizon": r[3],
                "objective": r[4],
                "kpis": json.loads(r[5])
            })
        return history
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to read database history: {str(e)}")
