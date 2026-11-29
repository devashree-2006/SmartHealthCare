import { useMemo, useState, useEffect } from "react";
import PageHeader from "../../components/PageHeader";
import AlertBox from "../../components/AlertBox";
import Modal from "../../components/Modal";
import ConfirmModal from "../../components/ConfirmModal";
import { ClipboardIcon, PlusIcon, SearchIcon, ShieldIcon } from "../../components/Icons";
import { apiRequest } from "../../services/api";
import { generateAiHandoverDraft, getDoctorPatients } from "../../services/careSyncApi";

function HandoverSummaries({ doctorId }) {
  const [summaries, setSummaries] = useState([]);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [selectedSummary, setSelectedSummary] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [patients, setPatients] = useState([]);
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiDraftMeta, setAiDraftMeta] = useState(null);

  const [form, setForm] = useState({
    patientId: "",
    patientName: "",
    condition: "",
    treatment: "",
    followUp: "",
    notes: "",
  });

  const validDoctorId =
    typeof doctorId === "string" && /^[a-f\d]{24}$/i.test(doctorId);

  useEffect(() => {
    if (!validDoctorId) {
      return;
    }

    const fetchHandovers = async () => {
      setLoading(true);
      setError("");

      try {
        const [data, patientData] = await Promise.all([
          apiRequest("/handovers"),
          getDoctorPatients().catch(() => []),
        ]);
        setSummaries(data);
        setPatients(Array.isArray(patientData) ? patientData : []);
      } catch (err) {
        setError(err.message || "Unable to connect to the server.");
      } finally {
        setLoading(false);
      }
    };

    fetchHandovers();
  }, [doctorId, validDoctorId]);

  const filteredSummaries = useMemo(() => {
    const term = search.toLowerCase().trim();

    return summaries.filter((summary) =>
      [
        summary.patientName,
        summary.condition,
        summary.treatment,
        summary.followUp,
        summary.notes,
      ].some((value) => (value || "").toLowerCase().includes(term))
    );
  }, [summaries, search]);

  function updateField(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function resetForm() {
    setSelectedPatientId("");
    setAiDraftMeta(null);
    setAiError("");
    setForm({
      patientId: "",
      patientName: "",
      condition: "",
      treatment: "",
      followUp: "",
      notes: "",
    });
  }

  function handleSelectPatient(patientId) {
    setSelectedPatientId(patientId);
    setAiError("");
    setAiDraftMeta(null);
    const chosen = patients.find((p) => p._id === patientId);
    setForm((prev) => ({
      ...prev,
      patientId: chosen ? chosen._id : "",
      patientName: chosen ? chosen.fullName : prev.patientName,
    }));
  }

  async function handleGenerateAiDraft() {
    if (!selectedPatientId) {
      setAiError("Select an assigned patient first to generate an AI handover draft.");
      return;
    }

    setAiGenerating(true);
    setAiError("");
    try {
      const res = await generateAiHandoverDraft({
        patientId: selectedPatientId,
        existingNotes: form.notes,
      });

      const obs = (res.draft?.importantObservations || []).join("; ");
      const tasks = (res.draft?.pendingTasks || []).join("; ");
      const formattedNotes = [
        obs ? `Observations: ${obs}` : "",
        tasks ? `Pending tasks: ${tasks}` : "",
      ]
        .filter(Boolean)
        .join("\n");

      setForm((prev) => ({
        ...prev,
        patientId: selectedPatientId,
        patientName: res.patientContext?.patientName || prev.patientName,
        condition: res.draft?.condition || prev.condition,
        treatment: res.draft?.ongoingTreatment || prev.treatment,
        followUp: res.draft?.followUpSummary || prev.followUp,
        notes: formattedNotes || prev.notes,
      }));
      setAiDraftMeta(res);
    } catch (err) {
      setAiError(
        err.message ||
          "Unable to generate AI handover draft. Continue using manual handover entry below."
      );
    } finally {
      setAiGenerating(false);
    }
  }

  async function saveSummary(event) {
    event.preventDefault();

    if (!validDoctorId) {
      setError("Doctor information is not loaded. Please wait and try again.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const data = await apiRequest("/handovers", {
        method: "POST",
        body: JSON.stringify(form),
      });

      setSummaries((previous) => [data.handover, ...previous]);

      resetForm();
      setShowForm(false);
      setMessage("Handover summary saved successfully!");
    } catch (err) {
      setError(err.message || "Unable to save handover.");
    } finally {
      setSaving(false);
    }
  }

  function deleteSummary(id) {
    setConfirmDeleteId(id);
  }

  async function confirmDeleteSummary() {
    const id = confirmDeleteId;
    if (!id) return;

    setDeletingId(id);
    setError("");
    setMessage("");

    try {
      await apiRequest(`/handovers/${id}`, { method: "DELETE" });

      setSummaries((previous) =>
        previous.filter((summary) => summary._id !== id)
      );

      if (selectedSummary?._id === id) {
        setSelectedSummary(null);
      }

      setConfirmDeleteId(null);
      setMessage("Handover summary deleted successfully!");
    } catch (err) {
      setConfirmDeleteId(null);
      setError(err.message || "Unable to delete handover.");
    } finally {
      setDeletingId(null);
    }
  }

  function formatDate(date) {
    if (!date) return "Date unavailable";
    return new Date(date).toLocaleString();
  }

  if (!validDoctorId) {
    return (
      <section className="cs-panel">
        <h2>Loading doctor information...</h2>
        <p style={{ color: "var(--cs-text-muted)", marginTop: 6 }}>
          Please wait while your Doctor Profile is loaded.
        </p>
      </section>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow="DOCTOR WORKSPACE · HANDOVERS"
        title="Handover Summaries"
        subtitle="Create and review clinical handover summaries."
        actions={
          <button
            className="cs-btn cs-btn--primary"
            type="button"
            onClick={() => {
              setSelectedSummary(null);
              setShowForm((previous) => !previous);
              setMessage("");
              setError("");
            }}
          >
            {!showForm && <PlusIcon size={16} />}
            <span>{showForm ? "Cancel" : "New Handover"}</span>
          </button>
        }
      />

      <AlertBox
        tone="info"
        title="Clinical handover workspace"
        message="Handover summaries are stored in MongoDB under the doctor's record. Use only authorized patient information."
      />

      {message && (
        <AlertBox
          tone="success"
          message={message}
          onDismiss={() => setMessage("")}
        />
      )}

      {error && (
        <AlertBox
          tone="danger"
          title="Error"
          message={error}
          onDismiss={() => setError("")}
        />
      )}

      {showForm && (
        <section className="cs-panel">
          <div className="cs-panel__header">
            <div>
              <h2>Create Handover Summary</h2>
              <p>Document clinical status manually or generate a Gemini AI draft to review and edit.</p>
            </div>
            <div className="cs-form-actions">
              <select
                aria-label="Select assigned patient for AI handover assist"
                className="cs-select cs-select--compact"
                value={selectedPatientId}
                onChange={(e) => handleSelectPatient(e.target.value)}
              >
                <option value="">Select patient for AI draft...</option>
                {patients.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.fullName} ({p.patientCode || "PAT"})
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="cs-btn cs-btn--soft cs-btn--sm"
                disabled={!selectedPatientId || aiGenerating}
                onClick={handleGenerateAiDraft}
              >
                <ShieldIcon size={14} />
                <span>{aiGenerating ? "Generating AI Draft..." : "Generate AI Draft"}</span>
              </button>
            </div>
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
            <div
              style={{
                padding: "14px 16px",
                marginBottom: 16,
                borderRadius: "var(--cs-radius-md)",
                background: "var(--cs-primary-subtle)",
                border: "1px solid var(--cs-primary-border)",
              }}
            >
              <div className="cs-list-card__top" style={{ marginBottom: 8 }}>
                <div className="cs-form-actions" style={{ gap: 8 }}>
                  <span className="cs-badge cs-badge--info">
                    AI-Generated Draft · Review Required
                  </span>
                  <span className="cs-badge cs-badge--neutral">
                    {aiDraftMeta.model}
                  </span>
                  {!aiDraftMeta.hasClinicalData && (
                    <span className="cs-badge cs-badge--warning">
                      Sparse Clinical Records
                    </span>
                  )}
                </div>
                <small className="cs-muted">
                  Records: {aiDraftMeta.patientContext?.recordsCount ?? 0} · Active Rx:{" "}
                  {aiDraftMeta.patientContext?.activePrescriptionsCount ?? 0}
                </small>
              </div>
              <p style={{ fontSize: 12, color: "var(--cs-text-secondary)", marginBottom: 8 }}>
                {aiDraftMeta.disclaimer}
              </p>
              <div className="cs-grid-2" style={{ marginBottom: 0, gap: 12 }}>
                <div>
                  <strong style={{ fontSize: 12 }}>Important Observations</strong>
                  <ul style={{ margin: "6px 0 0 18px", fontSize: 12, color: "var(--cs-text-secondary)" }}>
                    {(aiDraftMeta.draft?.importantObservations || []).map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <strong style={{ fontSize: 12 }}>Pending Tasks</strong>
                  <ul style={{ margin: "6px 0 0 18px", fontSize: 12, color: "var(--cs-text-secondary)" }}>
                    {(aiDraftMeta.draft?.pendingTasks || []).map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          <form className="cs-form" onSubmit={saveSummary}>
            <div className="cs-form-grid">
              <div className="cs-field">
                <label htmlFor="ho-patient">Patient name *</label>
                <input
                  id="ho-patient"
                  className="cs-input"
                  name="patientName"
                  value={form.patientName}
                  onChange={updateField}
                  placeholder="Enter patient name"
                  required
                />
              </div>

              <div className="cs-field">
                <label htmlFor="ho-condition">Current condition *</label>
                <input
                  id="ho-condition"
                  className="cs-input"
                  name="condition"
                  value={form.condition}
                  onChange={updateField}
                  placeholder="Brief condition"
                  required
                />
              </div>

              <div className="cs-field">
                <label htmlFor="ho-treatment">Treatment provided</label>
                <textarea
                  id="ho-treatment"
                  className="cs-textarea"
                  name="treatment"
                  value={form.treatment}
                  onChange={updateField}
                  placeholder="Treatment or care provided"
                  rows="3"
                />
              </div>

              <div className="cs-field">
                <label htmlFor="ho-followup">Follow-up instructions</label>
                <textarea
                  id="ho-followup"
                  className="cs-textarea"
                  name="followUp"
                  value={form.followUp}
                  onChange={updateField}
                  placeholder="Next steps or follow-up"
                  rows="3"
                />
              </div>

              <div className="cs-field cs-field--full">
                <label htmlFor="ho-notes">Additional notes</label>
                <textarea
                  id="ho-notes"
                  className="cs-textarea"
                  name="notes"
                  value={form.notes}
                  onChange={updateField}
                  placeholder="Other handover information"
                  rows="3"
                />
              </div>
            </div>

            <div>
              <button
                className="cs-btn cs-btn--primary"
                type="submit"
                disabled={saving}
              >
                {saving ? "Saving..." : "Save Handover"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="cs-panel">
        <div className="cs-panel__header">
          <div>
            <h2>Handover Records</h2>
            <p>Records retrieved from MongoDB.</p>
          </div>
          <span className="cs-badge cs-badge--primary">
            {summaries.length} {summaries.length === 1 ? "record" : "records"}
          </span>
        </div>

        <div className="cs-toolbar">
          <div className="cs-search-box">
            <SearchIcon size={16} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by patient, condition or treatment..."
              aria-label="Search handover summaries"
            />
          </div>
        </div>

        {loading ? (
          <div className="cs-empty-state">
            <h3>Loading handover records...</h3>
            <p>Please wait.</p>
          </div>
        ) : filteredSummaries.length === 0 ? (
          <div className="cs-empty-state">
            <div className="cs-empty-state__icon">
              <ClipboardIcon size={22} />
            </div>
            <h3>
              {summaries.length === 0
                ? "No handover summaries yet"
                : "No matching summaries"}
            </h3>
            <p>
              {summaries.length === 0
                ? "Create a handover summary to see it listed here."
                : "Try another patient name or search term."}
            </p>
            {summaries.length === 0 && (
              <button
                className="cs-btn cs-btn--secondary"
                type="button"
                onClick={() => setShowForm(true)}
              >
                Create First Handover
              </button>
            )}
          </div>
        ) : (
          <div className="cs-stack">
            {filteredSummaries.map((summary) => (
              <article className="cs-list-card" key={summary._id}>
                <div className="cs-avatar cs-avatar--md cs-avatar--blue">
                  {(summary.patientName || "NA")
                    .split(" ")
                    .map((part) => part[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase()}
                </div>

                <div className="cs-list-card__body">
                  <h3>{summary.patientName}</h3>
                  <p>{summary.condition}</p>
                  <span className="cs-list-card__meta">
                    {formatDate(summary.createdAt)}
                  </span>
                </div>

                <div className="cs-form-actions">
                  <button
                    className="cs-btn cs-btn--secondary cs-btn--sm"
                    type="button"
                    onClick={() => setSelectedSummary(summary)}
                  >
                    View
                  </button>

                  <button
                    className="cs-btn cs-btn--danger cs-btn--sm"
                    type="button"
                    disabled={deletingId === summary._id}
                    onClick={() => deleteSummary(summary._id)}
                  >
                    {deletingId === summary._id ? "Deleting..." : "Delete"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <Modal
        open={Boolean(selectedSummary)}
        onClose={() => setSelectedSummary(null)}
        eyebrow="HANDOVER DETAILS"
        title={selectedSummary?.patientName}
        titleId="handover-detail-title"
      >
        {selectedSummary && (
          <>
            <div className="cs-detail-list">
              <div className="cs-detail-row">
                <span>Current condition</span>
                <strong>{selectedSummary.condition || "Not provided"}</strong>
              </div>
              <div className="cs-detail-row">
                <span>Treatment provided</span>
                <strong>{selectedSummary.treatment || "Not provided"}</strong>
              </div>
              <div className="cs-detail-row">
                <span>Follow-up instructions</span>
                <strong>{selectedSummary.followUp || "Not provided"}</strong>
              </div>
              <div className="cs-detail-row">
                <span>Additional notes</span>
                <strong>{selectedSummary.notes || "None"}</strong>
              </div>
            </div>

            <p className="cs-demo-note" style={{ textAlign: "left" }}>
              Created: {formatDate(selectedSummary.createdAt)}
            </p>

            <div className="cs-modal__actions">
              <button
                type="button"
                className="cs-btn cs-btn--primary"
                onClick={() => setSelectedSummary(null)}
              >
                Close
              </button>
            </div>
          </>
        )}
      </Modal>

      <ConfirmModal
        open={Boolean(confirmDeleteId)}
        onClose={() => {
          if (!deletingId) setConfirmDeleteId(null);
        }}
        onConfirm={confirmDeleteSummary}
        title="Delete Handover Summary"
        message="Are you sure you want to permanently remove this clinical handover summary?"
        confirmLabel="Delete Summary"
        loading={Boolean(deletingId)}
      />
    </div>
  );
}

export default HandoverSummaries;
