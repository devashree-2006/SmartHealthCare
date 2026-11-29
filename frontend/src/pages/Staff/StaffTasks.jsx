import { useCallback, useEffect, useState } from "react";
import PageHeader from "../../components/PageHeader";
import StatCard from "../../components/StatCard";
import DataTable from "../../components/DataTable";
import AlertBox from "../../components/AlertBox";
import {
  ActivityIcon,
  CheckCircleIcon,
  ClipboardIcon,
  ClockIcon,
  SearchIcon,
} from "../../components/Icons";
import { apiRequest } from "../../services/api";

function StaffTasks() {
  const [tasks, setTasks] = useState([]);
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadTasks = useCallback(async () => {
    try {
      const data = await apiRequest("/staff-tasks");
      setTasks(data);
    } catch (err) {
      setError(err.message || "Unable to load tasks.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const data = await apiRequest("/staff-tasks");
        if (!cancelled) setTasks(data);
      } catch (err) {
        if (!cancelled) setError(err.message || "Unable to load tasks.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const completed = tasks.filter((t) => t.status === "Completed").length;
  const pending = tasks.filter((t) => t.status === "Pending").length;
  const inProgress = tasks.filter((t) => t.status === "In Progress").length;
  const progress = tasks.length
    ? Math.round((completed / tasks.length) * 100)
    : 0;

  const updateStatus = async (id, status) => {
    try {
      setError("");

      const updatedTask = await apiRequest(`/staff-tasks/${id}`, {
        method: "PUT",
        body: JSON.stringify({ status }),
      });

      setTasks((prev) =>
        prev.map((task) => (task._id === id ? updatedTask : task))
      );
    } catch (err) {
      setError(err.message || "Unable to update task.");
    }
  };

  const filteredTasks = tasks.filter((task) => {
    const matchesFilter = filter === "All" || task.status === filter;
    const query = search.toLowerCase();
    const matchesSearch =
      task.title.toLowerCase().includes(query) ||
      task.department.toLowerCase().includes(query);

    return matchesFilter && matchesSearch;
  });

  const priorityTone = {
    High: "cs-badge--danger",
    Medium: "cs-badge--warning",
    Low: "cs-badge--info",
  };

  const columns = [
    {
      key: "title",
      label: "Task Details",
      render: (task) => <strong>{task.title}</strong>,
    },
    { key: "department", label: "Department" },
    {
      key: "priority",
      label: "Priority",
      render: (task) => (
        <span
          className={`cs-badge ${
            priorityTone[task.priority] || "cs-badge--neutral"
          }`}
        >
          {task.priority}
        </span>
      ),
    },
    { key: "due", label: "Due Time" },
    {
      key: "status",
      label: "Status",
      render: (task) => (
        <select
          className="cs-select cs-select--compact"
          value={task.status}
          onChange={(e) => updateStatus(task._id, e.target.value)}
        >
          <option>Pending</option>
          <option>In Progress</option>
          <option>Completed</option>
        </select>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="STAFF WORKSPACE · TASKS"
        title="My Tasks"
        subtitle="View, manage, and update your assigned hospital duties."
      />

      {error && (
        <AlertBox
          tone="danger"
          message={error}
          actionLabel="Retry"
          onAction={loadTasks}
        />
      )}

      {loading ? (
        <div className="cs-panel">Loading staff tasks...</div>
      ) : (
        <>
          <section className="cs-stats-grid">
            <StatCard
              title="Total Tasks"
              value={tasks.length}
              icon={<ClipboardIcon size={19} />}
              tone="teal"
            />
            <StatCard
              title="Pending"
              value={pending}
              icon={<ClockIcon size={19} />}
              tone="amber"
            />
            <StatCard
              title="In Progress"
              value={inProgress}
              icon={<ActivityIcon size={19} />}
              tone="blue"
            />
            <StatCard
              title="Completed"
              value={completed}
              icon={<CheckCircleIcon size={19} />}
              tone="green"
            />
          </section>

          <section className="cs-panel">
            <div className="cs-panel__header">
              <div>
                <h2>Overall Task Progress</h2>
                <p>
                  You have completed {completed} out of {tasks.length} assigned
                  tasks.
                </p>
              </div>
              <span
                style={{
                  fontFamily: "var(--cs-font-display)",
                  fontSize: 24,
                  fontWeight: 800,
                  color: "var(--cs-primary)",
                }}
              >
                {progress}%
              </span>
            </div>

            <div className="cs-progress-track">
              <div
                className="cs-progress-fill"
                style={{ width: `${progress}%` }}
              />
            </div>
          </section>

          <section className="cs-panel">
            <div className="cs-toolbar">
              <div className="cs-search-box">
                <SearchIcon size={16} />
                <input
                  placeholder="Search tasks or departments..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <div className="cs-filter-pills">
                {["All", "Pending", "In Progress", "Completed"].map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`cs-filter-pill ${
                      filter === item ? "is-active" : ""
                    }`}
                    onClick={() => setFilter(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <DataTable
              columns={columns}
              rows={filteredTasks}
              emptyTitle="No matching tasks found"
              emptyMessage="Try adjusting your search or filter."
            />
          </section>
        </>
      )}

      <p className="cs-demo-note">CareSync · Staff Task Management</p>
    </div>
  );
}

export default StaffTasks;
