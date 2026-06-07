# Task Scheduler Optimization System

A complete constraint-aware job scheduling optimization system that organizes task allocations under strict dependency, skill, resource capacity, and daily shift window constraints.

This project implements a backend API in **FastAPI** leveraging Google's **OR-Tools CP-SAT Solver** alongside a custom **Greedy Priority Heuristic** baseline. Results are presented interactively on a responsive **React (Vite) Gantt Chart Dashboard** supporting what-if simulations.

---

## 📖 Project Overview

### The Problem
Traditional project management tools (like Trello or Jira) require humans to manually arrange timelines and assign resources. This manual process fails to scale when:
1. **Dependencies exist**: Task B cannot start until Task A finishes.
2. **Skill constraints apply**: Only specific resources can perform certain tasks.
3. **Calendar limitations exist**: Resources work specific daily shift hours (e.g., 9:00 - 17:00).
4. **Capacity bounds apply**: Resources cannot exceed maximum daily working hour limits (e.g., 8 hours/day).

### The Solution
This system models scheduling as a **Constraint Programming (CP)** optimization problem. It takes a list of tasks and resources, passes them through optimization engines, and returns a globally optimal or heuristic schedule that minimizes total task lateness and makespan.

---

## 🛠️ Tech Stack & Architecture

```
Task-Scheduler-Optimization-System/
│
├── data/                      # Dataset CSVs (Tasks & Resources)
│   ├── tasks.csv
│   └── resources.csv
│
├── docs/                      # Educational & Interview documentation
│   └── INTERVIEW_PREP.md
│
├── frontend/                  # React (Vite) Dashboard UI
│   ├── src/
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── package.json
│   └── index.html
│
├── src/                       # Python computational modules
│   ├── app.py                 # FastAPI Web API
│   ├── cpsat_solver.py        # CP-SAT Solver Engine
│   ├── greedy.py              # Topological Sort & Heuristic Engine
│   ├── metrics.py             # KPI Evaluation module
│   └── test_sched.py          # Pytest constraint test suite
│
├── main.py                    # Root server runner
├── requirements.txt           # Python dependency file
└── .gitignore
```

---

## 🧠 DSA & Optimization Concepts Used

### 1. Directed Acyclic Graphs (DAGs) & Topological Sort
Task dependency chains form a Directed Acyclic Graph. The Greedy scheduler uses **Kahn's Algorithm** to compute a valid execution order. It tracks in-degrees of nodes, processes completed tasks, and queues up downstream nodes.

### 2. Heap / Priority Queue
When determining the next task to process, the system uses a priority heap logic (tie-breaking by priority score and deadline) to ensure high-importance, time-sensitive tasks are prioritized.

### 3. Constraint Programming (CP-SAT)
Google's OR-Tools SAT solver resolves the mathematical schedule:
* **Interval Variables**: Tasks are modeled as variable intervals `[Start, Duration, End]`.
* **No-Overlap Constraints**: `AddNoOverlap` prevents assigning multiple tasks to the same resource simultaneously.
* **Conditional Enforcement**: `OnlyEnforceIf` maps daily working calendars using modulo arithmetic to force execution inside shift bounds.

---

## 🚀 Installation & Setup

### Prerequisites
* **Python 3.10+**
* **Node.js (v18+) & npm**

### 1. Backend Setup
1. Clone this repository and open the project directory.
2. Install Python dependencies:
   ```bash
   pip install -r requirements.txt
   ```
3. Run the FastAPI backend:
   ```bash
   python main.py
   ```
   The backend API will start at [http://127.0.0.1:8000](http://127.0.0.1:8000). You can explore the interactive API docs at [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs).

### 2. Frontend Setup
1. Open a new terminal session and navigate to the frontend folder:
   ```bash
   cd frontend
   ```
2. Install node packages:
   ```bash
   npm install
   ```
3. Run the Vite development server:
   ```bash
   npm run dev
   ```
   Open your browser to [http://localhost:5173](http://localhost:5173) to see the dashboard.

---

## 🧪 Running Automated Tests

A comprehensive test suite validates schedule feasibility, ensuring no overlaps occur, shift calendars are respected, skills are matched, and dependencies are followed.

Run tests from the root directory:
```bash
python -m pytest src/test_sched.py
```

---

## 📊 Sample Datasets & Outputs

### Input Tasks (`data/tasks.csv`)
| task_id | duration_h | deadline_h | priority | skill | depends_on |
|---------|------------|------------|----------|-------|------------|
| T1      | 4          | 24         | 3        | backend |            |
| T2      | 6          | 32         | 2        | frontend | T1         |
| T3      | 2          | 20         | 5        | qa    | T1         |
| T4      | 8          | 40         | 1        | backend |            |

### Expected API Response (`/solve`)
```json
{
  "status": "OPTIMAL",
  "engine": "cpsat",
  "horizon": 72,
  "objective": "lateness",
  "plan": [
    { "task_id": "T1", "res_id": "R1", "start": 9, "end": 13 },
    { "task_id": "T3", "res_id": "R1", "start": 13, "end": 15 },
    { "task_id": "T2", "res_id": "R2", "start": 13, "end": 19 },
    { "task_id": "T4", "res_id": "R1", "start": 33, "end": 41 }
  ],
  "kpis": {
    "tasks": 4,
    "on_time_pct": 100.0,
    "total_lateness_h": 0,
    "utilization_h": { "R1": 14, "R2": 6 }
  }
}
```

---

## 🎯 Learning Outcomes
* **Graph Algorithms**: Applied topological sorting to schedule task dependecies correctly.
* **Operational Optimization**: Formulated real-world constraints into mathematical variables inside a CP-SAT solver.
* **Full-stack API Integration**: Connected a Python FastAPI service with an interactive React SPA using CORS and SQLite.
* **What-If Simulations**: Implemented active re-solving scenarios, demonstrating how parameter changes affect execution timelines.
