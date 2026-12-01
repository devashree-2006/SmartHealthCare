import { useCallback, useEffect, useState } from "react";
import PageHeader from "../../components/PageHeader";
import StatCard from "../../components/StatCard";
import DataTable from "../../components/DataTable";
import AlertBox from "../../components/AlertBox";
import Modal from "../../components/Modal";
import ConfirmModal from "../../components/ConfirmModal";
import {
  ActivityIcon,
  CheckCircleIcon,
  ClockIcon,
  PlusIcon,
  SearchIcon,
} from "../../components/Icons";
import {
  getStaff,
  getStaffTasks,
  createStaffTask,
  updateStaffTask,
  deleteStaffTask,
} from "../../services/adminApi";

const initialForm = {
  title: "",
  department: "",
  priority: "Medium",
  status: "Pending",
  due: "",
  assignedTo: "",
};

export default function StaffTaskManagement() {
  const [tasks, setTasks] = useState([]);
  const [staff, setStaff] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [confirmTask, setConfirmTask] = useState(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const [taskData, staffData] = await Promise.all([
        getStaffTasks(),
        getStaff(),
      ]);
      setTasks(taskData);
      setStaff(staffData);
    } catch (err) {
      setError(err.message || "Unable to load staff tasks.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setForm(initialForm);
    setEditingId(null);
    setError("");
    setSuccess("");
    setShowForm(true);
  };

  const openEdit = (task) => {
    setForm({
      title: task.title,
      department: task.department,
      priority: task.priority,
      status: task.status,
      due: task.due || "",
      assignedTo: task.assignedTo?._id || task.assignedTo || "",
    });
    setEditingId(task._id);
    setError("");
    setSuccess("");
    setShowForm(true);
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({
      ...previous,
      [name]: value,
      ...(name === "assignedTo" && value
        ? {
            department:
              staff.find((person) => person._id === value)?.department ||
              previous.department,
          }
        : {}),
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      if (!form.assignedTo) {
        throw new Error("Select a staff member to assign this task.");
      }

      if (editingId) {
        await updateStaffTask(editingId, form);
        setSuccess("Staff task updated successfully.");
      } else {
        await createStaffTask(form);
        setSuccess("Staff task assigned successfully.");
      }

      setShowForm(false);
      setForm(initialForm);
      setEditingId(null);
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to save staff task.");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!confirmTask) return;
    try {
      setSaving(true);
      await deleteStaffTask(confirmTask._id);
      setConfirmTask(null);
      setSuccess("Staff task deleted successfully.");
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to delete staff task.");
    } finally {
      setSaving(false);
    }
  };

  const pending = tasks.filter((task) => task.status === "Pending").length;
  const inProgress = tasks.filter((task) => task.status === "In Progress").length;
  const completed = tasks.filter((task) => task.status === "Completed").length;

  const filteredTasks = tasks.filter((task) => {
    const assignee = task.assignedTo;
    const assigneeName =
      typeof assignee === "object" && assignee
        ? assignee.name
        : staff.find((person) => person._id === assignee)?.name || "";
    const query = search.toLowerCase();
    const matchesSearch =
      task.title?.toLowerCase().includes(query) ||
      task.department?.toLowerCase().includes(query) ||
      assigneeName.toLowerCase().includes(query);
    const matchesStatus =
      statusFilter === "All" || task.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const priorityTone = {
    High: "cs-badge--danger",
    Medium: "cs-badge--warning",
    Low: "cs-badge--info",
  };

  const columns = [
    { key: "title", label: "Task", render: (task) => <strong>{task.title}</strong> },
    {
      key: "assignedTo",
      label: "Assigned Staff",
      render: (task) =>
        typeof task.assignedTo === "object" && task.assignedTo
          ? `${task.assignedTo.name} (${task.assignedTo.staffId})`
          : "Unassigned",
    },
    { key: "department", label: "Department" },
    {
      key: "priority",
      label: "Priority",
      render: (task) => (
        <span className={`cs-badge ${priorityTone[task.priority] || "cs-badge--neutral"}`}>
          {task.priority}
        </span>
      ),
    },
    { key: "due", label: "Due" },
    {
      key: "status",
      label: "Status",
      render: (task) => (
        <span
          className={`cs-badge ${
            task.status === "Completed"
              ? "cs-badge--success"
              : task.status === "In Progress"
                ? "cs-badge--primary"
                : "cs-badge--warning"
          }`}
        >
          {task.status}
        </span>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      render: (task) => (
        <div className="cs-form-actions">
          <button
            type="button"
            className="cs-btn cs-btn--soft cs-btn--sm"
            onClick={() => openEdit(task)}
          >
            Edit
          </button>
          <button
            type="button"
            className="cs-btn cs-btn--danger cs-btn--sm"
            onClick={() => setConfirmTask(task)}
          >
            Delete
          </button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="ADMINISTRATION · WORKFORCE"
        title="Staff Task Management"
        subtitle="Create tasks and assign duties to hospital staff."
        actions={
          <button type="button" className="cs-btn cs-btn--primary" onClick={openCreate}>
            <PlusIcon size={16} />
            <span>Assign Task</span>
          </button>
        }
      />

      {error && (
        <AlertBox tone="danger" message={error} onDismiss={() => setError("")} />
      )}
      {success && (
        <AlertBox tone="success" message={success} onDismiss={() => setSuccess("")} />
      )}

      <section className="cs-stats-grid cs-stats-grid--3">
        <StatCard title="Pending" value={pending} icon={<ClockIcon size={19} />} tone="amber" />
        <StatCard title="In Progress" value={inProgress} icon={<ActivityIcon size={19} />} tone="blue" />
        <StatCard title="Completed" value={completed} icon={<CheckCircleIcon size={19} />} tone="green" />
      </section>

      <section className="cs-panel">
        <div className="cs-panel__header">
          <div>
            <h2>All Staff Tasks</h2>
            <p>Assigned duties and current progress.</p>
          </div>
          <span className="cs-badge cs-badge--primary">{tasks.length} tasks</span>
        </div>

        <div className="cs-toolbar">
          <div className="cs-search-box">
            <SearchIcon size={16} />
            <input
              type="search"
              placeholder="Search tasks, staff, or departments..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <select
            className="cs-select cs-select--compact"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            aria-label="Filter tasks by status"
          >
            <option value="All">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
          </select>
        </div>

        <DataTable
          columns={columns}
          rows={filteredTasks}
          loading={loading}
          loadingText="Loading staff tasks..."
          emptyTitle="No staff tasks found"
          emptyMessage="Assign a task to a staff member to get started."
        />
      </section>

      <Modal
        open={showForm}
        onClose={saving ? undefined : () => setShowForm(false)}
        eyebrow="STAFF WORK ASSIGNMENT"
        title={editingId ? "Edit Assigned Task" : "Assign New Task"}
        subtitle="The task will appear in the selected staff member's dashboard."
        size="lg"
      >
        <form className="cs-form" onSubmit={handleSubmit}>
          <div className="cs-form-grid">
            <div className="cs-field">
              <label htmlFor="task-title">Task Title</label>
              <input
                id="task-title"
                className="cs-input"
                name="title"
                value={form.title}
                onChange={handleChange}
                placeholder="e.g. Complete morning ward rounds"
                required
              />
            </div>

            <div className="cs-field">
              <label htmlFor="task-assignee">Assign To</label>
              <select
                id="task-assignee"
                className="cs-select"
                name="assignedTo"
                value={form.assignedTo}
                onChange={handleChange}
                required
              >
                <option value="">Select staff member</option>
                {staff.map((person) => (
                  <option key={person._id} value={person._id}>
                    {person.name} ({person.staffId}) - {person.department}
                  </option>
                ))}
              </select>
            </div>

            <div className="cs-field">
              <label htmlFor="task-department">Department</label>
              <input
                id="task-department"
                className="cs-input"
                name="department"
                value={form.department}
                onChange={handleChange}
                placeholder="Department"
                required
              />
            </div>

            <div className="cs-field">
              <label htmlFor="task-due">Due Time</label>
              <input
                id="task-due"
                className="cs-input"
                name="due"
                value={form.due}
                onChange={handleChange}
                placeholder="e.g. 10:30 AM"
              />
            </div>

            <div className="cs-field">
              <label htmlFor="task-priority">Priority</label>
              <select
                id="task-priority"
                className="cs-select"
                name="priority"
                value={form.priority}
                onChange={handleChange}
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>

            <div className="cs-field">
              <label htmlFor="task-status">Status</label>
              <select
                id="task-status"
                className="cs-select"
                name="status"
                value={form.status}
                onChange={handleChange}
              >
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
              </select>
            </div>
          </div>

          <div className="cs-modal__actions">
            <button
              type="button"
              className="cs-btn cs-btn--secondary"
              onClick={() => setShowForm(false)}
              disabled={saving}
            >
              Cancel
            </button>
            <button type="submit" className="cs-btn cs-btn--primary" disabled={saving}>
              {saving ? "Saving..." : editingId ? "Update Task" : "Assign Task"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(confirmTask)}
        onClose={() => setConfirmTask(null)}
        onConfirm={confirmDelete}
        title="Delete Staff Task"
        message={
          confirmTask
            ? `Delete "${confirmTask.title}"? It will be removed from the assigned staff member's task list.`
            : ""
        }
        confirmLabel="Delete Task"
        loading={saving}
      />
    </div>
  );
}
