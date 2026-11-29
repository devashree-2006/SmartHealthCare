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
  PlusIcon,
  SearchIcon,
  ShieldIcon,
} from "../../components/Icons";
import { apiRequest } from "../../services/api";
import { generateAiHandoverDraft, getPatients } from "../../services/careSyncApi";

function HandoverTasks() {
  const [handovers, setHandovers] = useState([]);
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [patients, setPatients] = useState([]);
  const [showNewModal, setShowNewModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState("");
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiDraftMeta, setAiDraftMeta] = useState(null);
  const [form, setForm] = useState({
    patientId: "",
    patient: "",
    ward: "General Ward",
    from: "Morning",
    to: "Evening",
    condition: "Stable",
    notes: "",
  });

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
        const [data, patientData] = await Promise.all([
          apiRequest("/staff-handovers"),
          getPatients().catch(() => []),
        ]);
        if (!cancelled) {
          setHandovers(data);
          setPatients(Array.isArray(patientData) ? patientData : []);
        }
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

  const handleOpenNewModal = () => {
    setModalError("");
    setAiError("");
    setAiDraftMeta(null);
    setForm({
      patientId: "",
      patient: "",
      ward: "General Ward",
      from: "Morning",
      to: "Evening",
      condition: "Stable",
      notes: "",
    });
    setShowNewModal(true);
  };

  const handleSelectPatient = (patientId) => {
    const p = patients.find((item) => item._id === patientId);
    setAiError("");
    setAiDraftMeta(null);
    setForm((prev) => ({
      ...prev,
      patientId,
      patient: p ? p.fullName : prev.patient,
    }));
  };

  const handleGenerateAiDraft = async () => {
    if (!form.patientId) {
      setAiError("Select a patient first to generate an AI handover summary.");
      return;
    }
    setAiGenerating(true);
    setAiError("");
    try {
      const res = await generateAiHandoverDraft({
        patientId: form.patientId,
        shiftFrom: form.from,
        shiftTo: form.to,
        existingNotes: form.notes,
      });

      const sections = [
        res.draft?.condition ? `Condition: ${res.draft.condition}` : "",
        res.draft?.ongoingTreatment ? `Treatment: ${res.draft.ongoingTreatment}` : "",
        res.draft?.importantObservations?.length
          ? `Observations: ${res.draft.importantObservations.join("; ")}`
          : "",
        res.draft?.pendingTasks?.length
          ? `Pending tasks: ${res.draft.pendingTasks.join("; ")}`
          : "",
      ].filter(Boolean);

      setForm((prev) => ({
        ...prev,
        patient: res.patientContext?.patientName || prev.patient,
        ward: res.patientContext?.ward || prev.ward,
        condition: res.draft?.recommendedShiftCondition || prev.condition,
        notes: sections.join("\n"),
      }));
      setAiDraftMeta(res);
    } catch (err) {
      setAiError(
        err.message ||
          "AI handover assist unavailable. You can still enter handover notes manually."
      );
    } finally {
      setAiGenerating(false);
    }
  };

  const handleCreateHandover = async (event) => {
    event.preventDefault();
    setSaving(true);
    setModalError("");
    setSuccess("");
    try {
      const created = await apiRequest("/staff-handovers", {
        method: "POST",
        body: JSON.stringify(form),
      });
      setHandovers((prev) => [created, ...prev]);
      setShowNewModal(false);
      setSuccess("Shift handover recorded successfully.");
    } catch (err) {
      setModalError(err.message || "Unable to save shift handover.");
    } finally {
      setSaving(false);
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
          <button
            type="button"
            className="cs-btn cs-btn--primary"
            onClick={handleOpenNewModal}
          >
            <PlusIcon size={16} />
            <span>New Handover / AI Assist</span>
          </button>
        }
      />

      {success && (
        <AlertBox
          tone="success"
          message={success}
          onDismiss={() => setSuccess("")}
        />
      )}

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

      <Modal
        open={showNewModal}
        onClose={() => {
          if (!saving) setShowNewModal(false);
        }}
        eyebrow="SHIFT HANDOVER"
        title="Create Shift Handover"
        subtitle="Enter handover notes manually or generate a structured AI draft from live patient records."
        size="lg"
      >
        <form className="cs-form" onSubmit={handleCreateHandover}>
          {modalError && (
            <AlertBox
              tone="danger"
              message={modalError}
              onDismiss={() => setModalError("")}
            />
          )}

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "flex-end",
              gap: 10,
              padding: 12,
              borderRadius: "var(--cs-radius-md)",
              background: "var(--cs-surface-subtle)",
              border: "1px solid var(--cs-border)",
            }}
          >
            <div className="cs-field" style={{ flex: 1, minWidth: 200 }}>
              <label htmlFor="stf-ho-patient-select">
                Select Patient for AI Handover Draft
              </label>
              <select
                id="stf-ho-patient-select"
                className="cs-select"
                value={form.patientId}
                onChange={(e) => handleSelectPatient(e.target.value)}
              >
                <option value="">Manual patient entry...</option>
                {patients.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.fullName} ({p.patientCode || "PAT"})
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              className="cs-btn cs-btn--soft"
              disabled={!form.patientId || aiGenerating}
              onClick={handleGenerateAiDraft}
            >
              <ShieldIcon size={15} />
              <span>{aiGenerating ? "Generating AI Draft..." : "Generate AI Draft"}</span>
            </button>
          </div>

          {aiError && (
            <AlertBox
              tone="warning"
              title="AI Handover Assist Unavailable"
              message={aiError}
              onDismiss={() => setAiError("")}
            />
          )}

          {aiDraftMeta && (
            <AlertBox
              tone="info"
              title={`AI-Generated Draft (${aiDraftMeta.model}) · Review Before Saving`}
              message={aiDraftMeta.disclaimer}
            />
          )}

          <div className="cs-form-grid">
            <div className="cs-field">
              <label htmlFor="stf-ho-patient">Patient Name *</label>
              <input
                id="stf-ho-patient"
                className="cs-input"
                value={form.patient}
                onChange={(e) => setForm({ ...form, patient: e.target.value })}
                required
              />
            </div>
            <div className="cs-field">
              <label htmlFor="stf-ho-ward">Ward *</label>
              <input
                id="stf-ho-ward"
                className="cs-input"
                value={form.ward}
                onChange={(e) => setForm({ ...form, ward: e.target.value })}
                required
              />
            </div>
            <div className="cs-field">
              <label htmlFor="stf-ho-from">From Shift *</label>
              <select
                id="stf-ho-from"
                className="cs-select"
                value={form.from}
                onChange={(e) => setForm({ ...form, from: e.target.value })}
              >
                <option value="Morning">Morning</option>
                <option value="Evening">Evening</option>
                <option value="Night">Night</option>
              </select>
            </div>
            <div className="cs-field">
              <label htmlFor="stf-ho-to">To Shift *</label>
              <select
                id="stf-ho-to"
                className="cs-select"
                value={form.to}
                onChange={(e) => setForm({ ...form, to: e.target.value })}
              >
                <option value="Morning">Morning</option>
                <option value="Evening">Evening</option>
                <option value="Night">Night</option>
              </select>
            </div>
            <div className="cs-field">
              <label htmlFor="stf-ho-condition">Condition *</label>
              <select
                id="stf-ho-condition"
                className="cs-select"
                value={form.condition}
                onChange={(e) => setForm({ ...form, condition: e.target.value })}
              >
                <option value="Stable">Stable</option>
                <option value="Under Observation">Under Observation</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
            <div className="cs-field cs-field--full">
              <label htmlFor="stf-ho-notes">Handover Summary &amp; Pending Tasks</label>
              <textarea
                id="stf-ho-notes"
                rows={5}
                className="cs-textarea"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Condition, treatment, observations, and pending shift tasks"
              />
            </div>
          </div>

          <div className="cs-modal__actions">
            <button
              type="button"
              className="cs-btn cs-btn--secondary"
              disabled={saving}
              onClick={() => setShowNewModal(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="cs-btn cs-btn--primary"
              disabled={saving}
            >
              {saving ? "Saving..." : "Save Shift Handover"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default HandoverTasks;
