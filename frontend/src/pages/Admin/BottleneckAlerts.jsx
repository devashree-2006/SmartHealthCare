import { useCallback, useEffect, useState } from "react";
import PageHeader from "../../components/PageHeader";
import StatCard from "../../components/StatCard";
import AlertBox from "../../components/AlertBox";
import ConfirmModal from "../../components/ConfirmModal";
import {
  ActivityIcon,
  AlertTriangleIcon,
  PlusIcon,
  RefreshIcon,
} from "../../components/Icons";
import {
  getBottleneckAlerts,
  createManualAlert,
  deleteManualAlert,
} from "../../services/adminApi";

const BottleneckAlerts = () => {
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [severityFilter, setSeverityFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");

  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [confirmAlertId, setConfirmAlertId] = useState(null);
  const [successMessage, setSuccessMessage] = useState("");

  const [formData, setFormData] = useState({
    title: "",
    department: "",
    severity: "Medium",
    description: "",
    status: "Active",
  });

  const fetchAlerts = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getBottleneckAlerts();
      setAlerts(data);
      setError("");
    } catch (err) {
      console.error("Unable to load alerts:", err);
      setError("Unable to load alerts. Please check the backend connection.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const data = await getBottleneckAlerts();
        if (!cancelled) {
          setAlerts(data);
          setError("");
        }
      } catch (err) {
        console.error("Unable to load alerts:", err);
        if (!cancelled) {
          setError("Unable to load alerts. Please check the backend connection.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleInputChange = (event) => {
    const { name, value } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleCreateAlert = async (event) => {
    event.preventDefault();

    try {
      setSaving(true);
      setError("");
      setSuccessMessage("");

      await createManualAlert(formData);

      setFormData({
        title: "",
        department: "",
        severity: "Medium",
        description: "",
        status: "Active",
      });

      setShowForm(false);
      setSuccessMessage("Manual alert created successfully!");

      await fetchAlerts();
    } catch (err) {
      setError(err.message || "Failed to create manual alert.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAlert = (id) => {
    setConfirmAlertId(id);
  };

  const confirmDeleteAlert = async () => {
    const id = confirmAlertId;
    if (!id) return;

    try {
      setDeletingId(id);
      setError("");
      setSuccessMessage("");

      await deleteManualAlert(id);

      setAlerts((previous) => previous.filter((alert) => alert.id !== id));
      setConfirmAlertId(null);
      setSuccessMessage("Manual alert deleted successfully!");
    } catch (err) {
      setConfirmAlertId(null);
      setError(err.message || "Failed to delete manual alert.");
    } finally {
      setDeletingId(null);
    }
  };

  const filteredAlerts = alerts.filter((alert) => {
    const matchesSeverity =
      severityFilter === "All" || alert.severity === severityFilter;

    const matchesStatus =
      statusFilter === "All" || alert.status === statusFilter;

    return matchesSeverity && matchesStatus;
  });

  const criticalCount = alerts.filter(
    (alert) => alert.severity === "Critical"
  ).length;

  const activeCount = alerts.filter(
    (alert) => alert.status === "Active"
  ).length;

  const severityBadgeClass = {
    Critical: "cs-badge--danger",
    High: "cs-badge--warning",
    Medium: "cs-badge--warning",
    Low: "cs-badge--info",
  };

  return (
    <div>
      <PageHeader
        eyebrow="ADMINISTRATION · MONITORING"
        title="Bottleneck Alerts"
        subtitle="Monitor potential hospital delays and resource pressure."
        actions={
          <>
            <button
              type="button"
              className="cs-btn cs-btn--secondary"
              onClick={fetchAlerts}
              disabled={loading}
            >
              <RefreshIcon size={15} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              className="cs-btn cs-btn--primary"
              onClick={() => {
                setShowForm(!showForm);
                setError("");
                setSuccessMessage("");
              }}
            >
              <PlusIcon size={15} />
              <span>Create Alert</span>
            </button>
          </>
        }
      />

      <section className="cs-stats-grid cs-stats-grid--3">
        <StatCard
          title="Total Alerts"
          value={alerts.length}
          icon={<AlertTriangleIcon size={19} />}
          tone="blue"
        />
        <StatCard
          title="Critical Alerts"
          value={criticalCount}
          icon={<AlertTriangleIcon size={19} />}
          tone="red"
        />
        <StatCard
          title="Active Alerts"
          value={activeCount}
          icon={<ActivityIcon size={19} />}
          tone="amber"
        />
      </section>

      {successMessage && (
        <AlertBox
          tone="success"
          message={successMessage}
          onDismiss={() => setSuccessMessage("")}
        />
      )}
      {error && (
        <AlertBox
          tone="danger"
          message={error}
          onDismiss={() => setError("")}
        />
      )}

      {showForm && (
        <section className="cs-panel">
          <div className="cs-panel__header">
            <div>
              <h2>Create Manual Alert</h2>
              <p>Broadcast a manual operational bottleneck alert.</p>
            </div>
          </div>

          <form className="cs-form" onSubmit={handleCreateAlert}>
            <div className="cs-form-grid">
              <div className="cs-field">
                <label htmlFor="alert-title">Alert Title *</label>
                <input
                  id="alert-title"
                  className="cs-input"
                  type="text"
                  name="title"
                  placeholder="Enter alert title"
                  value={formData.title}
                  onChange={handleInputChange}
                  required
                />
              </div>

              <div className="cs-field">
                <label htmlFor="alert-dept">Department *</label>
                <input
                  id="alert-dept"
                  className="cs-input"
                  type="text"
                  name="department"
                  placeholder="Enter department"
                  value={formData.department}
                  onChange={handleInputChange}
                  required
                />
              </div>

              <div className="cs-field">
                <label htmlFor="alert-severity">Severity *</label>
                <select
                  id="alert-severity"
                  className="cs-select"
                  name="severity"
                  value={formData.severity}
                  onChange={handleInputChange}
                  required
                >
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </div>

              <div className="cs-field">
                <label htmlFor="alert-status">Status</label>
                <select
                  id="alert-status"
                  className="cs-select"
                  name="status"
                  value={formData.status}
                  onChange={handleInputChange}
                >
                  <option value="Active">Active</option>
                  <option value="Monitoring">Monitoring</option>
                </select>
              </div>

              <div className="cs-field cs-field--full">
                <label htmlFor="alert-desc">Description *</label>
                <textarea
                  id="alert-desc"
                  className="cs-textarea"
                  name="description"
                  placeholder="Describe the bottleneck or issue"
                  value={formData.description}
                  onChange={handleInputChange}
                  required
                />
              </div>
            </div>

            <div className="cs-form-actions">
              <button
                type="submit"
                className="cs-btn cs-btn--primary"
                disabled={saving}
              >
                {saving ? "Saving..." : "Save Alert"}
              </button>
              <button
                type="button"
                className="cs-btn cs-btn--secondary"
                onClick={() => setShowForm(false)}
                disabled={saving}
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="cs-panel">
        <div className="cs-panel__header">
          <div>
            <h2>Alert Centre</h2>
            <p>Live automatic and manual bottleneck notifications</p>
          </div>
          <div className="cs-form-actions">
            <select
              className="cs-select cs-select--compact"
              value={severityFilter}
              onChange={(event) => setSeverityFilter(event.target.value)}
            >
              <option value="All">All Severity Levels</option>
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>

            <select
              className="cs-select cs-select--compact"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="All">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Monitoring">Monitoring</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="cs-empty-state">Loading alerts...</div>
        ) : filteredAlerts.length > 0 ? (
          <div className="cs-stack">
            {filteredAlerts.map((alert) => (
              <article className="cs-list-card" key={alert.id || alert._id}>
                <span className="cs-stat-icon cs-stat-icon--amber">
                  <AlertTriangleIcon size={18} />
                </span>

                <div className="cs-list-card__body">
                  <h3>{alert.title}</h3>
                  <p>{alert.description}</p>
                  <span className="cs-list-card__meta">
                    Department: {alert.department} · Reported: {alert.time} ·{" "}
                    {alert.source === "Manual"
                      ? "MANUAL ALERT"
                      : "AUTOMATIC ALERT"}
                  </span>
                </div>

                <div className="cs-form-actions">
                  <span
                    className={`cs-badge ${
                      severityBadgeClass[alert.severity] || "cs-badge--neutral"
                    }`}
                  >
                    {alert.severity}
                  </span>

                  <span
                    className={`cs-badge ${
                      alert.status === "Active"
                        ? "cs-badge--success"
                        : "cs-badge--neutral"
                    }`}
                  >
                    {alert.status}
                  </span>

                  {alert.source === "Manual" && (
                    <button
                      type="button"
                      className="cs-btn cs-btn--danger cs-btn--sm"
                      onClick={() => handleDeleteAlert(alert.id)}
                      disabled={deletingId === alert.id}
                    >
                      {deletingId === alert.id ? "Deleting..." : "Delete"}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="cs-empty-state">
            <h3>No current bottleneck alerts</h3>
            <p>
              Hospital resources are not currently meeting the configured alert
              thresholds.
            </p>
          </div>
        )}

        <p className="cs-demo-note" style={{ textAlign: "left" }}>
          Automatic alerts are generated using live bed occupancy and staff duty
          records. Manual alerts are created by an administrator.
        </p>
      </section>

      <ConfirmModal
        open={Boolean(confirmAlertId)}
        onClose={() => {
          if (!deletingId) setConfirmAlertId(null);
        }}
        onConfirm={confirmDeleteAlert}
        title="Delete Manual Alert"
        message="Are you sure you want to delete this manual alert?"
        confirmLabel="Delete Alert"
        loading={Boolean(deletingId)}
      />
    </div>
  );
};

export default BottleneckAlerts;
