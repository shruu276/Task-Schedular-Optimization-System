# Interview Preparation Guide: Task Scheduler Optimization System

This document contains 10 key technical and behavioral questions based on this project. Each question includes a summary explanation, a detailed technical breakdown, and how to frame the answer during an interview.

---

### 1. Explain your Task Scheduler Optimization System project.
* **Context**: This is the classic "elevator pitch" for your project. You must show the problem, your architecture, and the results.
* **Answer**:
  > "I built a constraint-aware Task Scheduler Optimization System that maps dependencies, employee skills, and shift calendars to create optimized schedules. The project is split into two layers: a fast **Greedy Heuristic Engine** built with topological sorting (Kahn's Algorithm) and a priority heap structure, and an **Optimal Solver Engine** using Google's **OR-Tools CP-SAT** constraint solver. It features a FastAPI backend logging scenarios into SQLite, and a React Gantt dashboard to run what-if analyses (like adding urgent tasks or modifying resource shift windows) in real-time."
* **Technical Highlights**:
  * Dual-engine scheduling: Heuristic baseline vs. Constraint Programming solver.
  * Integration of multi-level constraints: Task dependencies, skill matching, shift windows, and daily hours capacity.
  * Real-time FastAPI service with SQLite tracking.

---

### 2. What is the difference between a heuristic approach (Greedy) and an exact solver (CP-SAT)?
* **Context**: Demonstrates your understanding of optimization trade-offs (speed vs. quality).
* **Answer**:
  > "A **heuristic** (Greedy) makes local, immediate decisions at each step without backtracking. It is extremely fast ($O(N \log N)$) but can yield suboptimal schedules or fail to find a solution when constraints are tight. An **exact solver** (CP-SAT) uses mathematical modeling, search tree propagation, and boolean reasoning to guarantee global optimality (or prove infeasibility), but its runtime can grow exponentially in worst-case scenarios."
* **System Design impact**:
  * Greedy is excellent as a fallback engine or warm-starter.
  * CP-SAT is perfect for global scheduling where SLA compliance and minimizing cost are critical.

---

### 3. How did you model task dependencies in your code?
* **Context**: Checks your core DSA logic.
* **Answer**:
  > "For the Greedy engine, I modeled dependencies as a Directed Acyclic Graph (DAG) and resolved the execution sequence using **Kahn's Algorithm** for topological sorting. I tracked the in-degrees of all tasks and added zero-in-degree tasks to a priority queue, sorting them by priority and deadline. In the CP-SAT engine, dependencies were modeled mathematically by adding inequality constraints: `start_time[B] >= end_time[A]` whenever Task B depends on Task A."

---

### 4. How does the CP-SAT engine handle shift windows and daily capacity limits?
* **Context**: Checks your mathematical modeling capabilities.
* **Answer**:
  > "I introduced a binary decision variable `day_vars[task, resource, day]` which evaluates to `True` if a task is scheduled on a specific resource on a given day.
  > 
  > 1. **Shift Windows**: If `day_vars` is true for day `d`, the task's start time must be $\ge$ the shift start plus $24 \times d$, and its end time must be $\le$ the shift end plus $24 \times d$.
  > 2. **Daily Capacity**: For every resource and day, I added a constraint limiting the sum of durations of active tasks on that day to the resource's `max_hours_per_day` constraint.
  > 
  > This formulation completely prevents resource overloading and keeps tasks strictly inside their daily working hours."

---

### 5. Why did you choose Google OR-Tools CP-SAT instead of an Integer Linear Programming (ILP) solver?
* **Context**: Tests system design decision-making.
* **Answer**:
  > "CP-SAT uses Constraint Programming, which is highly optimized for scheduling problems that involve interval variables and discrete time steps. Features like `AddNoOverlap` and `IntervalVar` allow us to represent non-overlapping task intervals directly and efficiently. An ILP solver would require representing time in discrete binary buckets, resulting in a massive number of variables and constraints, which degrades performance."

---

### 6. How did you structure your FastAPI endpoints to support "What-If" simulation?
* **Context**: Focuses on backend engineering.
* **Answer**:
  > "I created a `/whatif` endpoint that accepts optional overrides, such as adding a new task object or modifying a resource's shift window. Instead of editing the baseline database CSVs, the service applies these updates in-memory to the parsed task list and resource registry. It then runs the CP-SAT solver on the updated dataset and returns the resulting plan and KPIs, allowing immediate visualization of tradeoffs."

---

### 7. What testing strategies did you use to verify scheduling correctness?
* **Context**: Proves your engineering quality standard.
* **Answer**:
  > "I built an automated pytest suite in `src/test_sched.py`. It runs both engines against a sample dataset and asserts feasibility by verifying:
  > 1. No task overlaps on any resource.
  > 2. Task starts occur strictly after dependency completions.
  > 3. Task skills map to resource capability sets.
  > 4. Schedule boundaries fit within shift windows and daily hour capacities."

---

### 8. What is the time complexity of your Greedy scheduler?
* **Context**: Checks core DSA efficiency analysis.
* **Answer**:
  > "Let $V$ be the number of tasks and $E$ be the number of dependency edges.
  > 1. **Topological sorting**: Initializing in-degrees and traversing the graph takes $O(V + E)$ time.
  > 2. **Task Sorting**: Re-sorting the queue at each iteration takes $O(V^2 \log V)$ in our simple array-based priority sorting, which can be optimized to $O(V \log V)$ using a binary heap.
  > 3. **Allocation**: For each task, we iterate through $R$ resources, checking daily windows. The allocation loop takes $O(V \times R \times D)$ where $D$ is the scheduling horizon in days.
  > 
  > Overall, the complexity is $O(V^2 \log V + V \cdot R \cdot D)$, which runs in milliseconds for hundreds of tasks."

---

### 9. How would you scale this system to support millions of tasks and resources?
* **Context**: System Design scalability check.
* **Answer**:
  > "CP-SAT solvers do not scale well past thousands of variables in a single optimization model. To scale:
  > 1. **Decomposition**: Divide the problem geographically, by department, or into rolling weekly windows.
  > 2. **Distributed Queue**: Process optimizations asynchronously. Instead of blocking HTTP requests, FastAPI would push optimization jobs to a Celery worker queue running Redis/RabbitMQ.
  > 3. **Hybrid Solvers**: Use the Greedy heuristic to generate a high-quality initial schedule, and pass this 'warm-start' solution to the CP-SAT solver to refine locally."

---

### 10. What did you learn or find most challenging about this project?
* **Context**: Behavioral question evaluating self-learning.
* **Answer**:
  > "The most challenging part was translating business logic—like shifts and daily capacities—into mathematical constraints for CP-SAT. Learning how to formulate conditional constraints using `OnlyEnforceIf` and interval variables in OR-Tools was highly rewarding and taught me how complex operations research problems are modeled in real-world systems like AWS or logistics platforms."
