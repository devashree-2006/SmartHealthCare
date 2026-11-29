import { useCallback, useEffect, useState } from "react";
import PageHeader from "../../components/PageHeader";
import StatCard from "../../components/StatCard";
import DataTable from "../../components/DataTable";
import AlertBox from "../../components/AlertBox";
import {
  ActivityIcon,
  CheckCircleIcon,
  ClipboardIcon,
  RefreshIcon,
} from "../../components/Icons";
import { getActivityLogs } from "../../services/adminApi";

const ActivityLog = () => {
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [moduleFilter, setModuleFilter] = useState("All");
  const [actionFilter, setActionFilter] = useState("All");

  const fetchActivities = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const data = await getActivityLogs();
      setActivities(Array.isArray(data) ? data : data.value || []);
    } catch (err) {
      setError(err.message || "Failed to load activity logs.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const data = await getActivityLogs();
        if (!cancelled) {
          setActivities(Array.isArray(data) ? data : data.value || []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Failed to load activity logs.");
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

  const filteredActivities = activities.filter((activity) => {
    const matchesModule =
      moduleFilter === "All" || activity.module === moduleFilter;

    const matchesAction =
      actionFilter === "All" || activity.action === actionFilter;

    return matchesModule && matchesAction;
  });

  const actionTone = {
    CREATE: "cs-badge--success",
    UPDATE: "cs-badge--info",
    DELETE: "cs-badge--danger",
  };

  const columns = [
    {
      key: "action",
      label: "Action",
      render: (activity) => (
        <span
          className={`cs-badge ${
            actionTone[activity.action] || "cs-badge--neutral"
          }`}
        >
          {activity.action}
        </span>
      ),
    },
    { key: "module", label: "Module" },
    { key: "description", label: "Description" },
    { key: "performedBy", label: "Performed By" },
    {
      key: "createdAt",
      label: "Date & Time",
      render: (activity) => new Date(activity.createdAt).toLocaleString(),
    },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="ADMINISTRATION · AUDIT LOGS"
        title="Admin Activity Log"
        subtitle="Track administrative activities and changes across hospital resources."
        actions={
          <button
            type="button"
            className="cs-btn cs-btn--primary"
            onClick={fetchActivities}
          >
            <RefreshIcon size={15} />
            <span>Refresh Logs</span>
          </button>
        }
      />

      <section className="cs-stats-grid">
        <StatCard
          title="Total Activities"
          value={activities.length}
          icon={<ClipboardIcon size={19} />}
          tone="teal"
        />
        <StatCard
          title="Created"
          value={activities.filter((a) => a.action === "CREATE").length}
          icon={<CheckCircleIcon size={19} />}
          tone="green"
        />
        <StatCard
          title="Updated"
          value={activities.filter((a) => a.action === "UPDATE").length}
          icon={<ActivityIcon size={19} />}
          tone="blue"
        />
        <StatCard
          title="Deleted"
          value={activities.filter((a) => a.action === "DELETE").length}
          icon={<ActivityIcon size={19} />}
          tone="red"
        />
      </section>

      {error && (
        <AlertBox
          tone="danger"
          message={error}
          actionLabel="Retry"
          onAction={fetchActivities}
        />
      )}

      <section className="cs-panel">
        <div className="cs-panel__header">
          <div>
            <h2>Activity History</h2>
            <p>Recent administrative actions</p>
          </div>

          <div className="cs-form-actions">
            <select
              className="cs-select cs-select--compact"
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value)}
            >
              <option value="All">All Modules</option>
              <option value="Admin Management">Admin Management</option>
              <option value="Doctor Management">Doctor Management</option>
              <option value="Staff Management">Staff Management</option>
              <option value="Patient Management">Patient Management</option>
              <option value="Appointment Management">Appointment Management</option>
              <option value="Bed Management">Bed Management</option>
              <option value="Bed Allocation">Bed Allocation</option>
              <option value="Admissions">Admissions</option>
              <option value="Departments">Departments</option>
              <option value="Wards">Wards</option>
              <option value="Medical Records">Medical Records</option>
              <option value="Prescriptions">Prescriptions</option>
              <option value="Bottleneck Alerts">Bottleneck Alerts</option>
              <option value="Emergency Support">Emergency Support</option>
              <option value="External Hospitals">External Hospitals</option>
              <option value="Bed Availability">Bed Availability</option>
              <option value="Hospital Referrals">Hospital Referrals</option>
            </select>

            <select
              className="cs-select cs-select--compact"
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
            >
              <option value="All">All Actions</option>
              <option value="CREATE">Create</option>
              <option value="UPDATE">Update</option>
              <option value="DELETE">Delete</option>
            </select>
          </div>
        </div>

        <DataTable
          columns={columns}
          rows={filteredActivities}
          loading={loading}
          loadingText="Loading activity logs..."
          emptyTitle="No activities found"
          emptyMessage="Administrative actions will be recorded here."
        />

        <p className="cs-demo-note" style={{ textAlign: "left" }}>
          Showing {filteredActivities.length} of {activities.length} activities
        </p>
      </section>
    </div>
  );
};

export default ActivityLog;
