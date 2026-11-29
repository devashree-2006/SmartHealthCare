import { useCallback, useEffect, useState } from "react";
import PageHeader from "../../components/PageHeader";
import StatCard from "../../components/StatCard";
import DataTable from "../../components/DataTable";
import Modal from "../../components/Modal";
import AlertBox from "../../components/AlertBox";
import {
  ActivityIcon,
  CheckCircleIcon,
  ClockIcon,
  PlusIcon,
  SearchIcon,
  TransferIcon,
} from "../../components/Icons";
import { apiRequest } from "../../services/api";

function PatientTransfers() {
  const [transfers, setTransfers] = useState([]);
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [modalError, setModalError] = useState("");

  const [form, setForm] = useState({
    patient: "",
    from: "",
    to: "",
    reason: "",
    priority: "Medium",
  });

  const loadTransfers = useCallback(async () => {
    try {
      const data = await apiRequest("/staff-transfers");
      setTransfers(data);
    } catch (err) {
      setError(err.message || "Unable to load patient transfers.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const data = await apiRequest("/staff-transfers");
        if (!cancelled) setTransfers(data);
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Unable to load patient transfers.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const completed = transfers.filter((t) => t.status === "Completed").length;
  const pending = transfers.filter((t) => t.status === "Pending").length;
  const progress = transfers.filter((t) => t.status === "In Progress").length;

  const updateStatus = async (id, status) => {
    try {
      setError("");

      const updatedTransfer = await apiRequest(`/staff-transfers/${id}`, {
        method: "PUT",
        body: JSON.stringify({ status }),
      });

      setTransfers((prev) =>
        prev.map((t) => (t._id === id ? updatedTransfer : t))
      );
    } catch (err) {
      setError(err.message || "Unable to update transfer status.");
    }
  };

  const addTransfer = async (e) => {
    e.preventDefault();
    setModalError("");

    if (form.from === form.to) {
      setModalError("Please select different source and destination wards.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const newTransfer = {
        ...form,
        status: "Pending",
        time: new Date().toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      };

      const savedTransfer = await apiRequest("/staff-transfers", {
        method: "POST",
        body: JSON.stringify(newTransfer),
      });

      setTransfers((prev) => [savedTransfer, ...prev]);

      setForm({
        patient: "",
        from: "",
        to: "",
        reason: "",
        priority: "Medium",
      });

      setShowForm(false);
    } catch (err) {
      setModalError(err.message || "Unable to create transfer.");
    } finally {
      setSaving(false);
    }
  };

  const filtered = transfers.filter((t) => {
    const matchesFilter = filter === "All" || t.status === filter;
    const query = search.toLowerCase();
    const matchesSearch =
      t.patient.toLowerCase().includes(query) ||
      t.from.toLowerCase().includes(query) ||
      t.to.toLowerCase().includes(query);

    return matchesFilter && matchesSearch;
  });

  const priorityTone = {
    High: "cs-badge--danger",
    Medium: "cs-badge--warning",
    Low: "cs-badge--info",
  };

  const statusTone = {
    Completed: "cs-badge--success",
    "In Progress": "cs-badge--info",
    Pending: "cs-badge--warning",
  };

  const columns = [
    {
      key: "patient",
      label: "Patient",
      render: (t) => <strong>{t.patient}</strong>,
    },
    { key: "from", label: "From" },
    { key: "to", label: "To" },
    { key: "reason", label: "Reason" },
    {
      key: "priority",
      label: "Priority",
      render: (t) => (
        <span
          className={`cs-badge ${
            priorityTone[t.priority] || "cs-badge--neutral"
          }`}
        >
          {t.priority}
        </span>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (t) => (
        <span
          className={`cs-badge ${statusTone[t.status] || "cs-badge--neutral"}`}
        >
          {t.status}
        </span>
      ),
    },
    {
      key: "update",
      label: "Update",
      render: (t) => (
        <select
          className="cs-select cs-select--compact"
          value={t.status}
          onChange={(e) => updateStatus(t._id, e.target.value)}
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
        eyebrow="STAFF WORKSPACE · TRANSFERS"
        title="Patient Transfers"
        subtitle="Manage patient movement safely between hospital wards."
        actions={
          <button
            type="button"
            className="cs-btn cs-btn--primary"
            onClick={() => {
              setModalError("");
              setShowForm(true);
            }}
          >
            <PlusIcon size={16} />
            <span>New Transfer</span>
          </button>
        }
      />

      {error && (
        <AlertBox
          tone="danger"
          message={error}
          actionLabel="Retry"
          onAction={loadTransfers}
        />
      )}

      {loading ? (
        <div className="cs-panel">Loading patient transfers...</div>
      ) : (
        <>
          <section className="cs-stats-grid">
            <StatCard
              title="Total Transfers"
              value={transfers.length}
              icon={<TransferIcon size={19} />}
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
              value={progress}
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
            <div className="cs-toolbar">
              <div className="cs-search-box">
                <SearchIcon size={16} />
                <input
                  placeholder="Search patient or ward..."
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
              rows={filtered}
              emptyTitle="No transfers found"
              emptyMessage="Try adjusting your search or filter."
            />
          </section>
        </>
      )}

      <Modal
        open={showForm}
        onClose={() => {
          setShowForm(false);
          setModalError("");
        }}
        eyebrow="WARD MOVEMENT"
        title="Create Patient Transfer"
        size="sm"
      >
        <form className="cs-form" onSubmit={addTransfer}>
          {modalError && (
            <AlertBox
              tone="danger"
              message={modalError}
              onDismiss={() => setModalError("")}
            />
          )}
          <div className="cs-field">
            <label htmlFor="tr-patient">Patient ID *</label>
            <input
              id="tr-patient"
              className="cs-input"
              required
              placeholder="Enter patient ID"
              value={form.patient}
              onChange={(e) => setForm({ ...form, patient: e.target.value })}
            />
          </div>

          <div className="cs-form-grid">
            <div className="cs-field">
              <label htmlFor="tr-from">From Ward *</label>
              <select
                id="tr-from"
                className="cs-select"
                required
                value={form.from}
                onChange={(e) => setForm({ ...form, from: e.target.value })}
              >
                <option value="">Select source ward</option>
                {["General Ward", "ICU", "Emergency", "Private Ward"].map(
                  (w) => (
                    <option key={w}>{w}</option>
                  )
                )}
              </select>
            </div>

            <div className="cs-field">
              <label htmlFor="tr-to">To Ward *</label>
              <select
                id="tr-to"
                className="cs-select"
                required
                value={form.to}
                onChange={(e) => setForm({ ...form, to: e.target.value })}
              >
                <option value="">Select destination ward</option>
                {["General Ward", "ICU", "Emergency", "Private Ward"].map(
                  (w) => (
                    <option key={w}>{w}</option>
                  )
                )}
              </select>
            </div>
          </div>

          <div className="cs-field">
            <label htmlFor="tr-priority">Priority</label>
            <select
              id="tr-priority"
              className="cs-select"
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
            >
              <option>High</option>
              <option>Medium</option>
              <option>Low</option>
            </select>
          </div>

          <div className="cs-field">
            <label htmlFor="tr-reason">Reason for Transfer *</label>
            <textarea
              id="tr-reason"
              className="cs-textarea"
              required
              rows="3"
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="Enter transfer reason"
            />
          </div>

          <div className="cs-modal__actions">
            <button
              type="button"
              className="cs-btn cs-btn--secondary"
              onClick={() => setShowForm(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="cs-btn cs-btn--primary"
              disabled={saving}
            >
              {saving ? "Saving..." : "Create Transfer"}
            </button>
          </div>
        </form>
      </Modal>

      <p className="cs-demo-note">
        CareSync · Staff Patient Transfer Management
      </p>
    </div>
  );
}

export default PatientTransfers;
