import { useEffect, useState } from "react";
import "./App.css";

const API_BASE = "http://127.0.0.1:8000";

export default function App() {
  // Solver settings
  const [engine, setEngine] = useState("cpsat");
  const [horizon, setHorizon] = useState(72);
  const [objective, setObjective] = useState("lateness");

  // Output data
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Run history
  const [history, setHistory] = useState([]);

  // What-If Form States
  const [newTaskId, setNewTaskId] = useState("");
  const [newTaskDur, setNewTaskDur] = useState(4);
  const [newTaskDdl, setNewTaskDdl] = useState(24);
  const [newTaskPrio, setNewTaskPrio] = useState(3);
  const [newTaskSkill, setNewTaskSkill] = useState("backend");
  const [newTaskDeps, setNewTaskDeps] = useState("");

  const [capacityResId, setCapacityResId] = useState("R1");
  const [capacityShiftEnd, setCapacityShiftEnd] = useState(17);

  // Load standard solution
  async function solve() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${API_BASE}/solve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ engine, horizon, objective }),
      });
      if (!response.ok) {
        const errJson = await response.json();
        throw new Error(errJson.detail || "Solver failed to execute.");
      }
      const result = await response.json();
      setData(result);
      loadHistory();
    } catch (err) {
      setError(err.message);
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  // Load SQLite history
  async function loadHistory() {
    try {
      const r = await fetch(`${API_BASE}/history`);
      if (r.ok) {
        setHistory(await r.json());
      }
    } catch (err) {
      console.error("Failed to load history", err);
    }
  }

  // Handle What-If analysis
  async function handleWhatIf(type) {
    setLoading(true);
    setError(null);
    try {
      const payload = { engine, horizon, objective };
      if (type === "add_task") {
        if (!newTaskId) throw new Error("Task ID cannot be empty.");
        payload.add_task = {
          task_id: newTaskId,
          duration_h: Number(newTaskDur),
          deadline_h: Number(newTaskDdl),
          priority: Number(newTaskPrio),
          skill: newTaskSkill,
          depends_on: newTaskDeps,
        };
      } else if (type === "capacity") {
        payload.change_capacity = {
          res_id: capacityResId,
          shift_end_h: Number(capacityShiftEnd),
        };
      }

      const response = await fetch(`${API_BASE}/whatif`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errJson = await response.json();
        throw new Error(errJson.detail || "What-If solver failed.");
      }
      const result = await response.json();
      setData(result);
      // Clean forms
      if (type === "add_task") {
        setNewTaskId("");
        setNewTaskDeps("");
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  // Solve on initial load & when parameters change
  useEffect(() => {
    solve();
  }, [engine, horizon, objective]);

  // Determine Gantt bar colors
  const getSkillGradient = (skill) => {
    switch (skill) {
      case "backend":
        return "linear-gradient(135deg, #a78bfa 0%, #7c3aed 100%)"; // violet
      case "frontend":
        return "linear-gradient(135deg, #38bdf8 0%, #0284c7 100%)"; // sky
      case "qa":
        return "linear-gradient(135deg, #34d399 0%, #059669 100%)"; // emerald
      default:
        return "linear-gradient(135deg, #9ca3af 0%, #4b5563 100%)";
    }
  };

  // Helper to map active resources
  const uniqueResources = data ? Array.from(new Set(data.plan.map((p) => p.res_id))) : [];

  return (
    <div style={{ display: "flex", minHeight: "100vh", maxWidth: "1600px", margin: "0 auto" }}>
      {/* Sidebar controls */}
      <aside
        style={{
          width: "360px",
          padding: "24px",
          borderRight: "1px solid var(--border-color)",
          display: "flex",
          flexDirection: "column",
          gap: "24px",
        }}
      >
        <div>
          <h2 style={{ fontSize: "1.4rem", fontWeight: "700", marginBottom: "8px", background: "linear-gradient(to right, #a78bfa, #38bdf8)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            Scheduler Configs
          </h2>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem" }}>
            Configure computational constraints & mathematical solvers.
          </p>
        </div>

        {/* Configurations */}
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label style={{ fontSize: "0.8rem", fontWeight: "600", color: "var(--text-secondary)" }}>
              OPTIMIZATION ENGINE
            </label>
            <select
              value={engine}
              onChange={(e) => setEngine(e.target.value)}
              style={{
                width: "100%",
                padding: "10px",
                borderRadius: "8px",
                backgroundColor: "#11131f",
                color: "white",
                border: "1px solid var(--border-color)",
                fontSize: "0.9rem",
              }}
            >
              <option value="cpsat">Google OR-Tools CP-SAT (Optimal)</option>
              <option value="greedy">Greedy Priority Heuristic (Baseline)</option>
            </select>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label style={{ fontSize: "0.8rem", fontWeight: "600", color: "var(--text-secondary)" }}>
              SOLVER OBJECTIVE
            </label>
            <select
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              disabled={engine === "greedy"}
              style={{
                width: "100%",
                padding: "10px",
                borderRadius: "8px",
                backgroundColor: "#11131f",
                color: "white",
                border: "1px solid var(--border-color)",
                fontSize: "0.9rem",
                opacity: engine === "greedy" ? 0.5 : 1,
              }}
            >
              <option value="lateness">Minimize Weighted Lateness</option>
              <option value="makespan">Minimize Makespan (Project Duration)</option>
              <option value="hybrid">Hybrid (Lateness + Makespan)</option>
            </select>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label style={{ fontSize: "0.8rem", fontWeight: "600", color: "var(--text-secondary)" }}>
              SCHEDULING HORIZON (HOURS)
            </label>
            <input
              type="number"
              value={horizon}
              onChange={(e) => setHorizon(Number(e.target.value))}
              style={{
                width: "100%",
                padding: "10px",
                borderRadius: "8px",
                backgroundColor: "#11131f",
                color: "white",
                border: "1px solid var(--border-color)",
                fontSize: "0.9rem",
              }}
            />
          </div>
        </div>

        {/* What-If Section */}
        <div style={{ borderTop: "1px solid var(--border-color)", paddingTop: "20px" }}>
          <h3 style={{ fontSize: "1.1rem", marginBottom: "12px", color: "white" }}>
            What-If Scenario Simulator
          </h3>

          {/* Form: Add task */}
          <div
            className="glow-card"
            style={{ padding: "16px", marginBottom: "16px", display: "flex", flexDirection: "column", gap: "10px" }}
          >
            <h4 style={{ fontSize: "0.85rem", color: "var(--text-secondary)", fontWeight: "600" }}>
              SIMULATE TASK ADDITION
            </h4>
            <input
              placeholder="Task ID (e.g. T5)"
              value={newTaskId}
              onChange={(e) => setNewTaskId(e.target.value)}
              style={{
                width: "100%",
                padding: "8px",
                borderRadius: "6px",
                backgroundColor: "#1a1d2e",
                color: "white",
                border: "1px solid var(--border-color)",
                fontSize: "0.85rem",
              }}
            />
            <div style={{ display: "flex", gap: "8px" }}>
              <input
                type="number"
                placeholder="Dur (h)"
                title="Duration in hours"
                value={newTaskDur}
                onChange={(e) => setNewTaskDur(e.target.value)}
                style={{
                  width: "50%",
                  padding: "8px",
                  borderRadius: "6px",
                  backgroundColor: "#1a1d2e",
                  color: "white",
                  border: "1px solid var(--border-color)",
                  fontSize: "0.85rem",
                }}
              />
              <input
                type="number"
                placeholder="Ddl (h)"
                title="Deadline in hours"
                value={newTaskDdl}
                onChange={(e) => setNewTaskDdl(e.target.value)}
                style={{
                  width: "50%",
                  padding: "8px",
                  borderRadius: "6px",
                  backgroundColor: "#1a1d2e",
                  color: "white",
                  border: "1px solid var(--border-color)",
                  fontSize: "0.85rem",
                }}
              />
            </div>
            <div style={{ display: "flex", gap: "8px" }}>
              <select
                value={newTaskSkill}
                onChange={(e) => setNewTaskSkill(e.target.value)}
                style={{
                  width: "50%",
                  padding: "8px",
                  borderRadius: "6px",
                  backgroundColor: "#1a1d2e",
                  color: "white",
                  border: "1px solid var(--border-color)",
                  fontSize: "0.85rem",
                }}
              >
                <option value="backend">Backend</option>
                <option value="frontend">Frontend</option>
                <option value="qa">QA</option>
              </select>
              <input
                type="number"
                placeholder="Priority (1-5)"
                min="1"
                max="5"
                value={newTaskPrio}
                onChange={(e) => setNewTaskPrio(e.target.value)}
                style={{
                  width: "50%",
                  padding: "8px",
                  borderRadius: "6px",
                  backgroundColor: "#1a1d2e",
                  color: "white",
                  border: "1px solid var(--border-color)",
                  fontSize: "0.85rem",
                }}
              />
            </div>
            <input
              placeholder="Depends On (e.g. T1|T2)"
              value={newTaskDeps}
              onChange={(e) => setNewTaskDeps(e.target.value)}
              style={{
                width: "100%",
                padding: "8px",
                borderRadius: "6px",
                backgroundColor: "#1a1d2e",
                color: "white",
                border: "1px solid var(--border-color)",
                fontSize: "0.85rem",
              }}
            />
            <button
              onClick={() => handleWhatIf("add_task")}
              style={{
                backgroundColor: "var(--accent-purple)",
                color: "white",
                border: "none",
                padding: "8px 12px",
                borderRadius: "6px",
                fontSize: "0.85rem",
                fontWeight: "600",
              }}
            >
              Add & Solve Task
            </button>
          </div>

          {/* Form: Shift end change */}
          <div className="glow-card" style={{ padding: "16px", display: "flex", flexDirection: "column", gap: "10px" }}>
            <h4 style={{ fontSize: "0.85rem", color: "var(--text-secondary)", fontWeight: "600" }}>
              SIMULATE RESOURCE CAPACITY
            </h4>
            <div style={{ display: "flex", gap: "8px" }}>
              <select
                value={capacityResId}
                onChange={(e) => setCapacityResId(e.target.value)}
                style={{
                  width: "50%",
                  padding: "8px",
                  borderRadius: "6px",
                  backgroundColor: "#1a1d2e",
                  color: "white",
                  border: "1px solid var(--border-color)",
                  fontSize: "0.85rem",
                }}
              >
                <option value="R1">Resource 1</option>
                <option value="R2">Resource 2</option>
              </select>
              <input
                type="number"
                placeholder="Shift End (h)"
                value={capacityShiftEnd}
                onChange={(e) => setCapacityShiftEnd(e.target.value)}
                style={{
                  width: "50%",
                  padding: "8px",
                  borderRadius: "6px",
                  backgroundColor: "#1a1d2e",
                  color: "white",
                  border: "1px solid var(--border-color)",
                  fontSize: "0.85rem",
                }}
              />
            </div>
            <button
              onClick={() => handleWhatIf("capacity")}
              style={{
                backgroundColor: "var(--accent-blue)",
                color: "white",
                border: "none",
                padding: "8px 12px",
                borderRadius: "6px",
                fontSize: "0.85rem",
                fontWeight: "600",
              }}
            >
              Modify Shift Capacity
            </button>
          </div>
        </div>
      </aside>

      {/* Main Dashboard Space */}
      <main style={{ flex: 1, padding: "32px", display: "flex", flexDirection: "column", gap: "28px", overflowY: "auto", maxHeight: "100vh" }}>
        {/* Header */}
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h1 style={{ fontSize: "2rem", fontWeight: "800", color: "#ffffff" }}>
              Task Scheduler Optimization Dashboard
            </h1>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.95rem" }}>
              Constraint-driven scheduler mapping task dependencies and skills to shift-limited working calendars.
            </p>
          </div>
          {loading && (
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <div
                style={{
                  width: "16px",
                  height: "16px",
                  border: "2px solid #8b5cf6",
                  borderTopColor: "transparent",
                  borderRadius: "50%",
                  animation: "spin 0.6s linear infinite",
                }}
              />
              <span style={{ fontSize: "0.85rem", color: "var(--accent-purple)", fontWeight: "600" }}>SOLVING...</span>
              <style>{`
                @keyframes spin {
                  0% { transform: rotate(0deg); }
                  100% { transform: rotate(360deg); }
                }
              `}</style>
            </div>
          )}
        </header>

        {/* Error handling */}
        {error && (
          <div
            style={{
              padding: "16px",
              backgroundColor: "rgba(244, 63, 94, 0.1)",
              border: "1px solid var(--accent-rose)",
              borderRadius: "12px",
              color: "#fda4af",
              fontSize: "0.9rem",
            }}
          >
            <strong>Solver Error:</strong> {error}
          </div>
        )}

        {/* KPI Panel */}
        {data && (
          <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "16px" }} className="animate-fade-in">
            {/* KPI 1 */}
            <div className="glow-card" style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "6px" }}>
              <span style={{ fontSize: "0.75rem", fontWeight: "700", color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase" }}>
                ON-TIME PERFORMANCE
              </span>
              <span style={{ fontSize: "2rem", fontWeight: "800", color: "var(--accent-emerald)" }}>
                {data.kpis.on_time_pct}%
              </span>
              <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                {data.kpis.completed_tasks.length} / {data.kpis.tasks} Tasks completed on schedule
              </span>
            </div>

            {/* KPI 2 */}
            <div className="glow-card" style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "6px" }}>
              <span style={{ fontSize: "0.75rem", fontWeight: "700", color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase" }}>
                TOTAL LATENESS
              </span>
              <span
                style={{
                  fontSize: "2rem",
                  fontWeight: "800",
                  color: data.kpis.total_lateness_h > 0 ? "var(--accent-rose)" : "var(--accent-emerald)",
                }}
              >
                {data.kpis.total_lateness_h}h
              </span>
              <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                Aggregated delay from task deadlines
              </span>
            </div>

            {/* KPI 3 */}
            <div className="glow-card" style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "6px" }}>
              <span style={{ fontSize: "0.75rem", fontWeight: "700", color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase" }}>
                RESOURCE UTILIZATION
              </span>
              <div style={{ display: "flex", gap: "12px", alignItems: "baseline" }}>
                {Object.entries(data.kpis.utilization_h).map(([rid, h]) => (
                  <span key={rid} style={{ fontSize: "0.95rem", fontWeight: "600", color: "#ffffff" }}>
                    {rid}: <b style={{ color: "var(--accent-purple)", fontSize: "1.1rem" }}>{h}h</b>
                  </span>
                ))}
              </div>
              <span style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: "auto" }}>
                Sum of active execution hours
              </span>
            </div>

            {/* KPI 4 */}
            <div className="glow-card" style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "6px" }}>
              <span style={{ fontSize: "0.75rem", fontWeight: "700", color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase" }}>
                SCHEDULING RESOLUTION
              </span>
              <span style={{ fontSize: "1.2rem", fontWeight: "700", color: "#ffffff", padding: "4px 0" }}>
                STATUS:{" "}
                <span className={`badge ${data.status === "OPTIMAL" ? "badge-emerald" : "badge-purple"}`}>
                  {data.status}
                </span>
              </span>
              <span style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: "auto" }}>
                Solved using {data.engine.toUpperCase()} engine
              </span>
            </div>
          </section>
        )}

        {/* Gantt Chart Panel */}
        {data && (
          <section className="glow-card animate-fade-in" style={{ padding: "24px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
              <h3 style={{ fontSize: "1.25rem", color: "white" }}>Execution Timeline (Gantt representation)</h3>
              <div style={{ display: "flex", gap: "8px" }}>
                <span style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                  <span style={{ display: "inline-block", width: "12px", height: "12px", borderRadius: "3px", background: "linear-gradient(135deg, #a78bfa 0%, #7c3aed 100%)" }} />
                  Backend (Skills)
                </span>
                <span style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                  <span style={{ display: "inline-block", width: "12px", height: "12px", borderRadius: "3px", background: "linear-gradient(135deg, #38bdf8 0%, #0284c7 100%)" }} />
                  Frontend (Skills)
                </span>
                <span style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                  <span style={{ display: "inline-block", width: "12px", height: "12px", borderRadius: "3px", background: "linear-gradient(135deg, #34d399 0%, #059669 100%)" }} />
                  QA (Skills)
                </span>
              </div>
            </div>

            {/* Gantt Grid container */}
            <div style={{ overflowX: "auto", position: "relative" }}>
              <div style={{ minWidth: "800px", paddingBottom: "16px" }}>
                {/* Timeline Hour ticks */}
                <div style={{ display: "flex", borderBottom: "1px solid var(--border-color)", paddingBottom: "8px", marginBottom: "8px", position: "relative" }}>
                  <div style={{ width: "80px", flexShrink: 0 }} /> {/* Spacer for Resource names */}
                  <div style={{ display: "flex", flex: 1, justifyContent: "space-between", position: "relative" }}>
                    {Array.from({ length: Math.ceil(horizon / 6) + 1 }).map((_, idx) => {
                      const hr = idx * 6;
                      return (
                        <div key={hr} style={{ fontSize: "0.75rem", color: "var(--text-muted)", width: "30px", textAlign: "center" }}>
                          {hr}h
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Resource Lanes */}
                {uniqueResources.map((rid) => {
                  const tasksOnResource = data.plan.filter((p) => p.res_id === rid);
                  return (
                    <div
                      key={rid}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        height: "56px",
                        borderBottom: "1px solid rgba(255,255,255,0.03)",
                        position: "relative",
                      }}
                    >
                      {/* Resource tag */}
                      <div style={{ width: "80px", flexShrink: 0, fontWeight: "700", color: "#ffffff", fontSize: "0.9rem" }}>
                        {rid}
                      </div>

                      {/* Timeline tracks with vertical guides */}
                      <div style={{ display: "flex", flex: 1, height: "100%", position: "relative" }}>
                        {/* Task Blocks */}
                        {tasksOnResource.map((p, i) => {
                          const leftPct = (p.start / horizon) * 100;
                          const widthPct = ((p.end - p.start) / horizon) * 100;
                          // Find original task properties for color selection & details
                          const fullTask = data.kpis.completed_tasks.find((t) => t.task_id === p.task_id) ||
                                           data.kpis.missed_tasks.find((t) => t.task_id === p.task_id);
                          const lateness = fullTask ? fullTask.lateness : 0;
                          const priority = fullTask ? fullTask.priority : 3;

                          // Skill mapping for visual styling
                          const isMissed = lateness > 0;

                          return (
                            <div
                              key={i}
                              title={`Task ID: ${p.task_id}\nTimeline: Hour ${p.start} to ${p.end}\nLateness: ${lateness}h\nPriority: ${priority}`}
                              style={{
                                position: "absolute",
                                left: `${leftPct}%`,
                                width: `${widthPct}%`,
                                height: "32px",
                                top: "12px",
                                background: getSkillGradient(p.task_id.startsWith("T3") ? "qa" : p.task_id.startsWith("T2") ? "frontend" : "backend"),
                                borderRadius: "6px",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                color: "white",
                                fontSize: "0.75rem",
                                fontWeight: "700",
                                cursor: "pointer",
                                boxShadow: "0 2px 8px rgba(0,0,0,0.25)",
                                border: isMissed ? "2px dashed var(--accent-rose)" : "1px solid rgba(255,255,255,0.15)",
                                transition: "transform 0.15s ease",
                              }}
                              onMouseEnter={(e) => (e.currentTarget.style.transform = "scale(1.05)")}
                              onMouseLeave={(e) => (e.currentTarget.style.transform = "scale(1)")}
                            >
                              {p.task_id}
                              {isMissed && <span style={{ marginLeft: "4px", color: "white" }}>⚠️</span>}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* Tasks Data Tables */}
        {data && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(400px, 1fr))", gap: "24px" }} className="animate-fade-in">
            {/* Completed On Time Tasks */}
            <div className="glow-card" style={{ padding: "20px" }}>
              <h3 style={{ fontSize: "1.1rem", marginBottom: "16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>Scheduled On-Time Tasks</span>
                <span className="badge badge-emerald">{data.kpis.completed_tasks.length} Tasks</span>
              </h3>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem", textAlign: "left" }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--border-color)", color: "var(--text-secondary)" }}>
                      <th style={{ padding: "8px" }}>ID</th>
                      <th style={{ padding: "8px" }}>Resource</th>
                      <th style={{ padding: "8px" }}>Timeline</th>
                      <th style={{ padding: "8px" }}>Deadline</th>
                      <th style={{ padding: "8px" }}>Priority</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.kpis.completed_tasks.map((t) => (
                      <tr key={t.task_id} style={{ borderBottom: "1px solid rgba(255,255,255,0.02)" }}>
                        <td style={{ padding: "8px", fontWeight: "700" }}>{t.task_id}</td>
                        <td style={{ padding: "8px" }}>{t.res_id}</td>
                        <td style={{ padding: "8px" }}>{t.start}h - {t.end}h</td>
                        <td style={{ padding: "8px" }}>{t.deadline}h</td>
                        <td style={{ padding: "8px" }}>
                          <span style={{ color: "var(--accent-purple)", fontWeight: "600" }}>{"★".repeat(t.priority)}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Missed Deadline Tasks */}
            <div className="glow-card" style={{ padding: "20px" }}>
              <h3 style={{ fontSize: "1.1rem", marginBottom: "16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>Missed Deadline Tasks</span>
                <span className="badge badge-rose">{data.kpis.missed_tasks.length} Tasks</span>
              </h3>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem", textAlign: "left" }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--border-color)", color: "var(--text-secondary)" }}>
                      <th style={{ padding: "8px" }}>ID</th>
                      <th style={{ padding: "8px" }}>Resource</th>
                      <th style={{ padding: "8px" }}>Finished</th>
                      <th style={{ padding: "8px" }}>Deadline</th>
                      <th style={{ padding: "8px" }}>Lateness</th>
                      <th style={{ padding: "8px" }}>Priority</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.kpis.missed_tasks.map((t) => (
                      <tr key={t.task_id} style={{ borderBottom: "1px solid rgba(255,255,255,0.02)" }}>
                        <td style={{ padding: "8px", fontWeight: "700", color: "#fda4af" }}>{t.task_id}</td>
                        <td style={{ padding: "8px" }}>{t.res_id}</td>
                        <td style={{ padding: "8px" }}>{t.end}h</td>
                        <td style={{ padding: "8px" }}>{t.deadline}h</td>
                        <td style={{ padding: "8px", color: "var(--accent-rose)", fontWeight: "600" }}>+{t.lateness}h</td>
                        <td style={{ padding: "8px" }}>
                          <span style={{ color: "var(--accent-purple)", fontWeight: "600" }}>{"★".repeat(t.priority)}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Database History Section */}
        <section className="glow-card" style={{ padding: "20px" }}>
          <h3 style={{ fontSize: "1.1rem", marginBottom: "16px" }}>Persistent Optimization History (SQLite logs)</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {history.length === 0 ? (
              <p style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>No runs recorded yet.</p>
            ) : (
              history.map((run) => (
                <div
                  key={run.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    padding: "12px 16px",
                    borderRadius: "8px",
                    backgroundColor: "#11131f",
                    border: "1px solid rgba(255,255,255,0.03)",
                    fontSize: "0.85rem",
                  }}
                >
                  <div>
                    <span style={{ fontWeight: "700", marginRight: "12px", color: "var(--accent-purple)" }}>
                      RUN #{run.id}
                    </span>
                    <span style={{ color: "var(--text-secondary)", marginRight: "12px" }}>
                      Engine: {run.engine.toUpperCase()}
                    </span>
                    <span style={{ color: "var(--text-muted)" }}>{run.timestamp}</span>
                  </div>
                  <div>
                    <span style={{ marginRight: "16px" }}>
                      On-Time: <b>{run.kpis.on_time_pct}%</b>
                    </span>
                    <span>
                      Lateness: <b>{run.kpis.total_lateness_h}h</b>
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
