import { useCallback, useState, useEffect } from "react";
import PageHeader from "../../components/PageHeader";
import StatCard from "../../components/StatCard";
import DataTable from "../../components/DataTable";
import Modal from "../../components/Modal";
import AlertBox from "../../components/AlertBox";
import {
  CheckCircleIcon,
  ClipboardIcon,
  ClockIcon,
  SearchIcon,
} from "../../components/Icons";
import { apiRequest } from "../../services/api";

function HandoverTasks() {
  const [handovers, setHandovers] = useState([]);
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadHandovers = useCallback(async () => {
    try {
      const data = await apiRequest("/staff-handovers");
      setHandovers(data);
    } catch (err) {
      setError(err.message || "Failed to load handovers");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const data = await apiRequest("/staff-handovers");
        if (!cancelled) setHandovers(data);
      } catch (err) {
        if (!cancelled) setError(err.message || "Failed to load handovers");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const completed = handovers.filter((h) => h.status === "Completed").length;
  const pending = handovers.filter((h) => h.status === "Pending").length;

  const updateStatus = async (id, status) => {
    try {
      setError("");

      const updated = await apiRequest(`/staff-handovers/${id}`, {
        method: "PUT",
        body: JSON.stringify({ status }),
      });

      setHandovers((prev) => prev.map((h) => (h._id === id ? updated : h)));

      setSelected((prev) => (prev && prev._id === id ? updated : prev));
    } catch (err) {
      setError(err.message || "Failed to update handover");
    }
  };

  const filtered = handovers.filter((h) => {
    const matchesFilter = filter === "All" || h.status === filter;

    const matchesSearch =
      h.patient.toLowerCase().includes(search.toLowerCase()) ||
      h.ward.toLowerCase().includes(search.toLowerCase());

    return matchesFilter && matchesSearch;
  });

  const columns = [
    {
      key: "patient",
      label: "Patient",
      render: (h) => <strong>{h.patient}</strong>,
    },
    { key: "ward", label: "Ward" },
    {
      key: "shift",
      label: "Shift Transfer",
      render: (h) => `${h.from} → ${h.to}`,
    },
    {
      key: "condition",
      label: "Condition",
      render: (h) => (
        <span
          className={`cs-badge ${
            h.condition === "Stable"
              ? "cs-badge--success"
              : h.condition === "Critical"
              ? "cs-badge--danger"
              : "cs-badge--warning"
          }`}
        >
          {h.condition}
        </span>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (h) => (
        <span
          className={`cs-badge ${
            h.status === "Completed" ? "cs-badge--success" : "cs-badge--warning"
          }`}
        >
          {h.status}
        </span>
      ),
    },
    {
      key: "actions",
      label: "Action",
      render: (h) => (
        <div className="cs-form-actions">
          <button
            type="button"
            className="cs-btn cs-btn--soft cs-btn--sm"
            onClick={() => setSelected(h)}
          >
            View
          </button>
          {h.status === "Pending" && (
            <button
              type="button"
              className="cs-btn cs-btn--primary cs-btn--sm"
              onClick={() => updateStatus(h._id, "Completed")}
            >
              Complete
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="STAFF WORKSPACE · HANDOVERS"
        title="Patient Handover Tasks"
        subtitle="Manage and review patient information during shift changes."
        actions={
          <span className="cs-badge cs-badge--primary">
            CareSync Staff Portal
          </span>
        }
      />

      {error && (
        <AlertBox
          tone="danger"
          message={error}
          actionLabel="Retry"
          onAction={loadHandovers}
        />
      )}

      {loading ? (
        <div className="cs-panel">Loading handover tasks...</div>
      ) : (
        <>
          <section className="cs-stats-grid cs-stats-grid--3">
            <StatCard
              title="Total Handovers"
              value={handovers.length}
              icon={<ClipboardIcon size={19} />}
              tone="teal"
            />
            <StatCard
              title="Pending Handovers"
              value={pending}
              icon={<ClockIcon size={19} />}
              tone="amber"
            />
            <StatCard
              title="Completed Handovers"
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
                {["All", "Pending", "Completed"].map((item) => (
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
              emptyTitle="No handovers found"
              emptyMessage="Try adjusting your search or status filter."
            />
          </section>
        </>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        eyebrow="SHIFT HANDOVER"
        title="Handover Details"
        size="sm"
      >
        {selected && (
          <>
            <div className="cs-detail-list">
              <div className="cs-detail-row">
                <span>Patient</span>
                <strong>{selected.patient}</strong>
              </div>
              <div className="cs-detail-row">
                <span>Ward</span>
                <strong>{selected.ward}</strong>
              </div>
              <div className="cs-detail-row">
                <span>From</span>
                <strong>{selected.from}</strong>
              </div>
              <div className="cs-detail-row">
                <span>To</span>
                <strong>{selected.to}</strong>
              </div>
              <div className="cs-detail-row">
                <span>Condition</span>
                <strong>{selected.condition}</strong>
              </div>
              <div className="cs-detail-row">
                <span>Status</span>
                <strong>{selected.status}</strong>
              </div>
              <div className="cs-detail-row">
                <span>Handover Notes</span>
                <strong>{selected.notes || "None"}</strong>
              </div>
            </div>

            <div className="cs-modal__actions">
              {selected.status === "Pending" && (
                <button
                  type="button"
                  className="cs-btn cs-btn--primary"
                  onClick={() => updateStatus(selected._id, "Completed")}
                >
                  Mark as Completed
                </button>
              )}
              <button
                type="button"
                className="cs-btn cs-btn--secondary"
                onClick={() => setSelected(null)}
              >
                Close
              </button>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}

export default HandoverTasks;
