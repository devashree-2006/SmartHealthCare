import { useMemo, useState, useEffect } from "react";
import { createPortal } from "react-dom";
import PageHeader from "../../components/PageHeader";
import AlertBox from "../../components/AlertBox";
import Modal from "../../components/Modal";
import ConfirmModal from "../../components/ConfirmModal";
import HandoverDocument from "../../components/HandoverDocument";
import {
  ClipboardIcon,
  FileTextIcon,
  PlusIcon,
  PrinterIcon,
  SearchIcon,
  ShieldIcon,
  UsersIcon,
} from "../../components/Icons";
import { apiRequest } from "../../services/api";
import {
  generateAiHandoverDraft,
  getDoctorDirectory,
  getDoctorPatients,
  shareHandoverSummary,
} from "../../services/careSyncApi";

function getRefId(ref) {
  if (!ref) return "";
  return typeof ref === "object" ? ref._id || "" : String(ref);
}

function formatDoctorLabel(doc) {
  if (!doc || typeof doc !== "object") return "CareSync Doctor";
  const prefixName = doc.name?.startsWith("Dr.") ? doc.name : `Dr. ${doc.name || "Doctor"}`;
  const detail = doc.specialization || doc.departmentId?.name || doc.doctorCode;
  return detail ? `${prefixName} (${detail})` : prefixName;
}

const SBAR_SECTIONS = [
  {
    key: "patientInformation",
    title: "Patient Information",
    fields: [
      { key: "patientName", label: "Patient Name" },
      { key: "patientCode", label: "UHID / Patient ID" },
      { key: "ageAndSex", label: "Age / Sex" },
      { key: "address", label: "Address" },
      { key: "admissionCode", label: "IP No / Admission ID" },
      { key: "admissionDateTime", label: "Admission Date" },
      { key: "handoverDateTime", label: "Handover Date & Time" },
      { key: "assignedDoctor", label: "Treating Consultant" },
      { key: "department", label: "Department" },
      { key: "wardAndBed", label: "Ward / Bed" },
    ],
  },
  {
    key: "clinicalInformation",
    title: "Clinical Information",
    fields: [
      { key: "consultantName", label: "Consultant Name" },
      { key: "finalDiagnosis", label: "Final Diagnosis", multiline: true },
      { key: "allergies", label: "Allergies" },
      { key: "chiefComplaints", label: "Chief Complaints", multiline: true },
      { key: "generalExaminationAndVitals", label: "General Examination / Vital Signs", multiline: true },
      { key: "systemicExamination", label: "Systemic Examination", multiline: true },
      { key: "labInvestigations", label: "Lab Investigations", multiline: true },
      { key: "otherInvestigations", label: "Other Investigations", multiline: true },
      { key: "treatmentAndHospitalCourse", label: "Treatment and Hospital Course", multiline: true },
    ],
  },
  {
    key: "situation",
    title: "SBAR · Situation",
    fields: [
      { key: "currentCondition", label: "Current Patient Condition", multiline: true },
      { key: "primaryDiagnosis", label: "Primary Diagnosis" },
      { key: "reasonForAdmission", label: "Reason for Handover / Admission", multiline: true },
      { key: "clinicalStatus", label: "Current Clinical Status" },
    ],
  },
  {
    key: "background",
    title: "SBAR · Background",
    fields: [
      { key: "medicalHistory", label: "Relevant Medical History", multiline: true },
      { key: "knownAllergies", label: "Known Allergies" },
      { key: "previousSurgeries", label: "Previous Surgeries" },
      { key: "currentMedications", label: "Current Medications", multiline: true },
      { key: "investigationReports", label: "Relevant Investigation Reports", multiline: true },
    ],
  },
  {
    key: "assessment",
    title: "SBAR · Assessment",
    fields: [
      { key: "latestVitals", label: "Latest Available Vital Signs", multiline: true },
      { key: "clinicalObservations", label: "Recent Clinical Observations", multiline: true },
      { key: "testResults", label: "Relevant Test Results", multiline: true },
      { key: "conditionChanges", label: "Changes in Patient Condition", multiline: true },
      { key: "pendingInvestigations", label: "Pending Investigations", multiline: true },
    ],
  },
  {
    key: "recommendation",
    title: "SBAR · Recommendation & Pending Tasks",
    fields: [
      { key: "treatmentAndMedications", label: "Treatment & Medication to Continue", multiline: true },
      { key: "pendingTestsAndProcedures", label: "Pending Tests & Procedures", multiline: true },
      { key: "followUpRequirements", label: "Follow-Up Requirements", multiline: true },
      { key: "monitoringInstructions", label: "Monitoring Instructions", multiline: true },
      { key: "nextShiftTasks", label: "Important Tasks for Next Shift", multiline: true },
    ],
  },
  {
    key: "handoverDetails",
    title: "Doctor / Handover Details",
    fields: [
      { key: "treatingDoctor", label: "Treating Doctor" },
      { key: "handedOverBy", label: "Handover Prepared By" },
      { key: "receivedBy", label: "Received By" },
      { key: "handoverDateTime", label: "Date & Time" },
      { key: "reviewStatus", label: "Review & Acknowledgement Status" },
    ],
  },
];

function HandoverSummaries({ doctorId }) {
  const [summaries, setSummaries] = useState([]);
  const [search, setSearch] = useState("");
  const [viewScope, setViewScope] = useState("all");
  const [showForm, setShowForm] = useState(false);
  const [selectedSummary, setSelectedSummary] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [patients, setPatients] = useState([]);
  const [peerDoctors, setPeerDoctors] = useState([]);
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiDraftMeta, setAiDraftMeta] = useState(null);
  const [sbarDraft, setSbarDraft] = useState(null);
  const [draftViewMode, setDraftViewMode] = useState("document");
  const [createShareDoctorIds, setCreateShareDoctorIds] = useState([]);
  const [createShareNote, setCreateShareNote] = useState("");

  const [shareTargetSummary, setShareTargetSummary] = useState(null);
  const [shareDoctorIds, setShareDoctorIds] = useState([]);
  const [shareNote, setShareNote] = useState("");
  const [shareDoctorSearch, setShareDoctorSearch] = useState("");
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState("");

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
        const [data, patientData, directoryData] = await Promise.all([
          apiRequest("/handovers"),
          getDoctorPatients().catch(() => []),
          getDoctorDirectory().catch(() => []),
        ]);
        setSummaries(Array.isArray(data) ? data : []);
        setPatients(Array.isArray(patientData) ? patientData : []);
        setPeerDoctors(
          Array.isArray(directoryData)
            ? directoryData.filter(
                (doc) => doc?._id !== doctorId && doc?.isActive !== false
              )
            : []
        );
      } catch (err) {
        setError(err.message || "Unable to connect to the server.");
      } finally {
        setLoading(false);
      }
    };

    fetchHandovers();
  }, [doctorId, validDoctorId]);

  const scopeCounts = useMemo(() => {
    let mine = 0;
    let shared = 0;
    for (const summary of summaries) {
      if (getRefId(summary.doctorId) === doctorId) {
        mine += 1;
      } else {
        shared += 1;
      }
    }
    return { all: summaries.length, mine, shared };
  }, [summaries, doctorId]);

  const filteredSummaries = useMemo(() => {
    const term = search.toLowerCase().trim();

    return summaries.filter((summary) => {
      const owned = getRefId(summary.doctorId) === doctorId;
      if (viewScope === "mine" && !owned) return false;
      if (viewScope === "shared" && owned) return false;

      if (!term) return true;

      const sharedDoctorText = (summary.sharedWith || [])
        .map((item) => item?.doctorId?.name || "")
        .join(" ");

      return [
        summary.patientName,
        summary.condition,
        summary.treatment,
        summary.followUp,
        summary.notes,
        summary.doctorId?.name,
        summary.doctorId?.specialization,
        sharedDoctorText,
      ].some((value) => (value || "").toLowerCase().includes(term));
    });
  }, [summaries, search, viewScope, doctorId]);

  const filteredModalDoctors = useMemo(() => {
    const term = shareDoctorSearch.toLowerCase().trim();
    if (!term) return peerDoctors;
    return peerDoctors.filter((doc) =>
      [doc.name, doc.specialization, doc.doctorCode, doc.departmentId?.name].some(
        (value) => (value || "").toLowerCase().includes(term)
      )
    );
  }, [peerDoctors, shareDoctorSearch]);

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
    setSbarDraft(null);
    setDraftViewMode("document");
    setAiError("");
    setCreateShareDoctorIds([]);
    setCreateShareNote("");
    setForm({
      patientId: "",
      patientName: "",
      condition: "",
      treatment: "",
      followUp: "",
      notes: "",
    });
  }

  function toggleDoctorId(setter, id) {
    setter((previous) =>
      previous.includes(id)
        ? previous.filter((item) => item !== id)
        : [...previous, id]
    );
  }

  function openShareModal(summary) {
    const existingIds = (summary.sharedWith || [])
      .map((entry) => getRefId(entry?.doctorId))
      .filter(Boolean);
    const existingNote =
      (summary.sharedWith || []).find((entry) => entry?.note)?.note || "";
    setShareTargetSummary(summary);
    setShareDoctorIds(existingIds);
    setShareNote(existingNote);
    setShareDoctorSearch("");
    setShareError("");
  }

  async function saveShareSettings(event) {
    event.preventDefault();
    if (!shareTargetSummary?._id) return;

    setSharing(true);
    setShareError("");
    setError("");
    setMessage("");

    try {
      const res = await shareHandoverSummary(shareTargetSummary._id, {
        doctorIds: shareDoctorIds,
        shareNote,
      });

      const updated = res.handover;
      if (updated?._id) {
        setSummaries((previous) =>
          previous.map((item) => (item._id === updated._id ? updated : item))
        );
        if (selectedSummary?._id === updated._id) {
          setSelectedSummary(updated);
        }
      }

      setShareTargetSummary(null);
      setMessage(res.message || "Handover sharing updated successfully.");
    } catch (err) {
      setShareError(err.message || "Unable to update handover sharing.");
    } finally {
      setSharing(false);
    }
  }

  function handleSelectPatient(patientId) {
    setSelectedPatientId(patientId);
    setAiError("");
    setAiDraftMeta(null);
    setSbarDraft(null);
    const chosen = patients.find((p) => p._id === patientId);
    setForm((prev) => ({
      ...prev,
      patientId: chosen ? chosen._id : "",
      patientName: chosen ? chosen.fullName : prev.patientName,
    }));
  }

  function updateSbarField(sectionKey, fieldKey, value) {
    setSbarDraft((previous) => {
      if (!previous) return previous;
      return {
        ...previous,
        [sectionKey]: {
          ...(previous[sectionKey] || {}),
          [fieldKey]: value,
        },
      };
    });

    if (sectionKey === "situation" && fieldKey === "currentCondition") {
      setForm((prev) => ({ ...prev, condition: value }));
    } else if (sectionKey === "recommendation" && fieldKey === "treatmentAndMedications") {
      setForm((prev) => ({ ...prev, treatment: value }));
    } else if (sectionKey === "recommendation" && fieldKey === "followUpRequirements") {
      setForm((prev) => ({ ...prev, followUp: value }));
    }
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

      const nextSbar = res.draft?.sbar || null;
      if (nextSbar) {
        const receivedNames = peerDoctors
          .filter((doc) => createShareDoctorIds.includes(doc._id))
          .map((doc) => formatDoctorLabel(doc))
          .join(", ");
        setSbarDraft({
          ...nextSbar,
          handoverDetails: {
            ...(nextSbar.handoverDetails || {}),
            receivedBy:
              receivedNames ||
              nextSbar.handoverDetails?.receivedBy ||
              "Pending assignment",
            reviewStatus: "Reviewed & Approved by Clinician",
          },
        });
        setDraftViewMode("document");
      }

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
        body: JSON.stringify({
          ...form,
          sbarReport: sbarDraft || undefined,
          aiGenerated: Boolean(aiDraftMeta),
          reviewStatus: aiDraftMeta ? "AI Reviewed & Saved" : "Manual Entry",
          sharedWithDoctorIds: createShareDoctorIds,
          shareNote: createShareNote,
        }),
      });

      setSummaries((previous) => [data.handover, ...previous]);

      const sharedCount = (data.handover?.sharedWith || []).length;
      resetForm();
      setShowForm(false);
      setMessage(
        sharedCount > 0
          ? `Handover summary saved and shared with ${sharedCount} ${sharedCount === 1 ? "doctor" : "doctors"}!`
          : "Handover summary saved successfully!"
      );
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

  const printableDocProps = useMemo(() => {
    if (selectedSummary) {
      return { summary: selectedSummary };
    }
    if (showForm && sbarDraft) {
      return { sbarReport: sbarDraft, aiGenerated: Boolean(aiDraftMeta) };
    }
    return null;
  }, [selectedSummary, showForm, sbarDraft, aiDraftMeta]);

  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    document.body.classList.toggle(
      "cs-has-handover-print",
      Boolean(printableDocProps)
    );
    return () => {
      document.body.classList.remove("cs-has-handover-print");
    };
  }, [printableDocProps]);

  function handlePrintDocument() {
    window.print();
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
              className="cs-no-print"
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                padding: "10px 14px",
                marginBottom: 14,
                borderRadius: "var(--cs-radius-sm)",
                background: "var(--cs-surface-subtle, #f8fafc)",
                border: "1px solid var(--cs-border)",
              }}
            >
              <div style={{ fontSize: 12.5, color: "var(--cs-text-secondary)" }}>
                <strong>AI Draft Ready ({aiDraftMeta.model})</strong> ·{" "}
                {aiDraftMeta.disclaimer}
              </div>

              <div className="cs-form-actions" style={{ gap: 8 }}>
                <button
                  type="button"
                  className={`cs-btn cs-btn--sm ${
                    draftViewMode === "document"
                      ? "cs-btn--primary"
                      : "cs-btn--secondary"
                  }`}
                  onClick={() => setDraftViewMode("document")}
                >
                  <FileTextIcon size={14} />
                  <span>Document Preview</span>
                </button>
                <button
                  type="button"
                  className={`cs-btn cs-btn--sm ${
                    draftViewMode === "edit"
                      ? "cs-btn--primary"
                      : "cs-btn--secondary"
                  }`}
                  onClick={() => setDraftViewMode("edit")}
                >
                  <span>Edit Fields</span>
                </button>
                <button
                  type="button"
                  className="cs-btn cs-btn--secondary cs-btn--sm"
                  onClick={handlePrintDocument}
                >
                  <PrinterIcon size={14} />
                  <span>Print / Download PDF</span>
                </button>
              </div>
            </div>
          )}

          <form className="cs-form" onSubmit={saveSummary}>
            {sbarDraft && draftViewMode === "document" && (
              <div className="cs-a4-preview-frame" style={{ marginBottom: 16 }}>
                <HandoverDocument
                  sbarReport={sbarDraft}
                  aiGenerated={Boolean(aiDraftMeta)}
                />
              </div>
            )}

            {sbarDraft && draftViewMode === "edit" && (
              <div
                style={{
                  display: "grid",
                  gap: 14,
                  marginBottom: 16,
                }}
              >
                {SBAR_SECTIONS.map((section) => (
                  <div
                    key={section.key}
                    style={{
                      padding: "14px 16px",
                      borderRadius: "var(--cs-radius-md)",
                      border: "1px solid var(--cs-border)",
                      background: "var(--cs-surface-subtle, #f8fafc)",
                    }}
                  >
                    <h3 style={{ margin: "0 0 10px 0", fontSize: 15 }}>
                      {section.title}
                    </h3>
                    <div className="cs-form-grid">
                      {section.fields.map((field) => {
                        const fieldId = `sbar-${section.key}-${field.key}`;
                        const value =
                          sbarDraft?.[section.key]?.[field.key] ?? "Not recorded";
                        return (
                          <div
                            key={field.key}
                            className={`cs-field ${
                              field.multiline ? "cs-field--full" : ""
                            }`}
                          >
                            <label htmlFor={fieldId}>{field.label}</label>
                            {field.multiline ? (
                              <textarea
                                id={fieldId}
                                className="cs-textarea"
                                rows="2"
                                value={value}
                                onChange={(event) =>
                                  updateSbarField(
                                    section.key,
                                    field.key,
                                    event.target.value
                                  )
                                }
                              />
                            ) : (
                              <input
                                id={fieldId}
                                className="cs-input"
                                value={value}
                                onChange={(event) =>
                                  updateSbarField(
                                    section.key,
                                    field.key,
                                    event.target.value
                                  )
                                }
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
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

              <div className="cs-field cs-field--full">
                <label>Share with other doctors (optional)</label>
                {peerDoctors.length === 0 ? (
                  <p className="cs-muted" style={{ fontSize: 13 }}>
                    No other active CareSync doctors available to share with.
                  </p>
                ) : (
                  <div
                    style={{
                      padding: "12px 14px",
                      borderRadius: "var(--cs-radius-md)",
                      border: "1px solid var(--cs-border)",
                      background: "var(--cs-surface-subtle, #f8fafc)",
                    }}
                  >
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
                        gap: 8,
                        maxHeight: 160,
                        overflowY: "auto",
                        marginBottom: createShareDoctorIds.length > 0 ? 10 : 0,
                      }}
                    >
                      {peerDoctors.map((doc) => {
                        const checked = createShareDoctorIds.includes(doc._id);
                        return (
                          <label
                            key={doc._id}
                            style={{
                              display: "flex",
                              alignItems: "flex-start",
                              gap: 8,
                              padding: "6px 8px",
                              borderRadius: "var(--cs-radius-sm)",
                              border: `1px solid ${
                                checked ? "var(--cs-primary)" : "var(--cs-border)"
                              }`,
                              background: checked
                                ? "var(--cs-primary-subtle)"
                                : "var(--cs-surface, #fff)",
                              cursor: "pointer",
                              fontSize: 13,
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                toggleDoctorId(setCreateShareDoctorIds, doc._id)
                              }
                            />
                            <span>
                              <strong>{formatDoctorLabel(doc)}</strong>
                            </span>
                          </label>
                        );
                      })}
                    </div>

                    {createShareDoctorIds.length > 0 && (
                      <input
                        className="cs-input"
                        value={createShareNote}
                        onChange={(event) => setCreateShareNote(event.target.value)}
                        placeholder="Optional handoff note for selected doctors..."
                        aria-label="Handoff share note"
                      />
                    )}
                  </div>
                )}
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
              placeholder="Search by patient, condition, treatment or doctor..."
              aria-label="Search handover summaries"
            />
          </div>

          <div className="cs-form-actions" role="group" aria-label="Filter handovers by ownership">
            {[
              { id: "all", label: `All (${scopeCounts.all})` },
              { id: "mine", label: `Created by Me (${scopeCounts.mine})` },
              { id: "shared", label: `Shared with Me (${scopeCounts.shared})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`cs-btn cs-btn--sm ${
                  viewScope === tab.id ? "cs-btn--primary" : "cs-btn--secondary"
                }`}
                onClick={() => setViewScope(tab.id)}
              >
                {tab.label}
              </button>
            ))}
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
            {filteredSummaries.map((summary) => {
              const owned = getRefId(summary.doctorId) === doctorId;
              const recipients = (summary.sharedWith || []).filter((item) => item?.doctorId);
              const myShareEntry = !owned
                ? recipients.find((item) => getRefId(item.doctorId) === doctorId)
                : null;

              return (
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
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        gap: 8,
                        marginBottom: 4,
                      }}
                    >
                      <h3 style={{ margin: 0 }}>{summary.patientName}</h3>
                      {owned ? (
                        <span className="cs-badge cs-badge--primary">Created by You</span>
                      ) : (
                        <span className="cs-badge cs-badge--info">Shared with You</span>
                      )}
                      {owned && recipients.length > 0 && (
                        <span className="cs-badge cs-badge--neutral">
                          Shared with {recipients.length}{" "}
                          {recipients.length === 1 ? "doctor" : "doctors"}
                        </span>
                      )}
                      {summary.sbarReport && (
                        <span className="cs-badge cs-badge--info">SBAR Report</span>
                      )}
                    </div>
                    <p>{summary.condition}</p>
                    <span className="cs-list-card__meta">
                      {formatDate(summary.createdAt)}
                      {!owned && summary.doctorId && (
                        <> · From {formatDoctorLabel(summary.doctorId)}</>
                      )}
                      {owned && recipients.length > 0 && (
                        <>
                          {" "}
                          · Shared with{" "}
                          {recipients
                            .map((item) => formatDoctorLabel(item.doctorId))
                            .join(", ")}
                        </>
                      )}
                      {myShareEntry?.note && <> · Note: {myShareEntry.note}</>}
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

                    {owned && (
                      <button
                        className="cs-btn cs-btn--soft cs-btn--sm"
                        type="button"
                        onClick={() => openShareModal(summary)}
                      >
                        <UsersIcon size={14} />
                        <span>{recipients.length > 0 ? "Manage Share" : "Share"}</span>
                      </button>
                    )}

                    {owned && (
                      <button
                        className="cs-btn cs-btn--danger cs-btn--sm"
                        type="button"
                        disabled={deletingId === summary._id}
                        onClick={() => deleteSummary(summary._id)}
                      >
                        {deletingId === summary._id ? "Deleting..." : "Delete"}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <Modal
        open={Boolean(selectedSummary)}
        onClose={() => setSelectedSummary(null)}
        eyebrow="CLINICAL HANDOVER DOCUMENT"
        title={`Patient Handover Summary · ${selectedSummary?.patientName || ""}`}
        titleId="handover-detail-title"
        size="xl"
      >
        {selectedSummary && (
          <>
            <div
              className="cs-no-print"
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                paddingBottom: 8,
              }}
            >
              <div style={{ fontSize: 12.5, color: "var(--cs-text-muted)" }}>
                <span>
                  Author:{" "}
                  <strong>
                    {getRefId(selectedSummary.doctorId) === doctorId
                      ? "You"
                      : formatDoctorLabel(selectedSummary.doctorId)}
                  </strong>
                </span>
                {(selectedSummary.sharedWith || []).length > 0 && (
                  <span>
                    {" "}
                    · Shared with{" "}
                    {selectedSummary.sharedWith
                      .map((entry) => formatDoctorLabel(entry.doctorId))
                      .join(", ")}
                  </span>
                )}
              </div>

              <div className="cs-form-actions" style={{ gap: 8 }}>
                <button
                  type="button"
                  className="cs-btn cs-btn--secondary cs-btn--sm"
                  onClick={handlePrintDocument}
                >
                  <PrinterIcon size={14} />
                  <span>Print / Download PDF</span>
                </button>
                {getRefId(selectedSummary.doctorId) === doctorId && (
                  <button
                    type="button"
                    className="cs-btn cs-btn--soft cs-btn--sm"
                    onClick={() => openShareModal(selectedSummary)}
                  >
                    <UsersIcon size={14} />
                    <span>Share with Doctors</span>
                  </button>
                )}
              </div>
            </div>

            <div className="cs-a4-preview-frame">
              <HandoverDocument summary={selectedSummary} />
            </div>

            <div className="cs-modal__actions cs-no-print">
              <button
                type="button"
                className="cs-btn cs-btn--secondary"
                onClick={handlePrintDocument}
              >
                <PrinterIcon size={15} />
                <span>Print / Download PDF</span>
              </button>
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

      <Modal
        open={Boolean(shareTargetSummary)}
        onClose={() => {
          if (!sharing) setShareTargetSummary(null);
        }}
        eyebrow="MULTI-DOCTOR CARE COORDINATION"
        title={`Share Handover: ${shareTargetSummary?.patientName || ""}`}
        titleId="handover-share-title"
      >
        {shareTargetSummary && (
          <form className="cs-form" onSubmit={saveShareSettings}>
            <p style={{ fontSize: 13, color: "var(--cs-text-secondary)", marginTop: 0 }}>
              Select the doctors who should receive read access to this patient&apos;s handover summary.
            </p>

            {shareError && (
              <AlertBox
                tone="danger"
                title="Unable to share handover"
                message={shareError}
                onDismiss={() => setShareError("")}
              />
            )}

            <div className="cs-search-box" style={{ marginBottom: 10 }}>
              <SearchIcon size={16} />
              <input
                value={shareDoctorSearch}
                onChange={(event) => setShareDoctorSearch(event.target.value)}
                placeholder="Search CareSync doctors by name or specialty..."
                aria-label="Search doctors to share handover with"
              />
            </div>

            {filteredModalDoctors.length === 0 ? (
              <p className="cs-muted" style={{ fontSize: 13 }}>
                No matching active doctors found.
              </p>
            ) : (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  maxHeight: 220,
                  overflowY: "auto",
                  padding: 4,
                  marginBottom: 12,
                }}
              >
                {filteredModalDoctors.map((doc) => {
                  const checked = shareDoctorIds.includes(doc._id);
                  return (
                    <label
                      key={doc._id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 10,
                        padding: "10px 12px",
                        borderRadius: "var(--cs-radius-md)",
                        border: `1px solid ${
                          checked ? "var(--cs-primary)" : "var(--cs-border)"
                        }`,
                        background: checked
                          ? "var(--cs-primary-subtle)"
                          : "var(--cs-surface, #fff)",
                        cursor: "pointer",
                      }}
                    >
                      <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDoctorId(setShareDoctorIds, doc._id)}
                        />
                        <span>
                          <strong style={{ display: "block", fontSize: 14 }}>
                            {doc.name?.startsWith("Dr.") ? doc.name : `Dr. ${doc.name}`}
                          </strong>
                          <small className="cs-muted">
                            {doc.specialization || "General"} ·{" "}
                            {doc.departmentId?.name || doc.doctorCode || "CareSync"}
                          </small>
                        </span>
                      </span>
                      {checked && <span className="cs-badge cs-badge--info">Selected</span>}
                    </label>
                  );
                })}
              </div>
            )}

            <div className="cs-field">
              <label htmlFor="share-handoff-note">Handoff note for receiving doctors (optional)</label>
              <input
                id="share-handoff-note"
                className="cs-input"
                value={shareNote}
                onChange={(event) => setShareNote(event.target.value)}
                placeholder="e.g. Patient referred for secondary consultation; review treatment plan."
              />
            </div>

            <div className="cs-modal__actions">
              <button
                type="button"
                className="cs-btn cs-btn--secondary"
                disabled={sharing}
                onClick={() => setShareTargetSummary(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="cs-btn cs-btn--primary"
                disabled={sharing}
              >
                {sharing
                  ? "Saving..."
                  : shareDoctorIds.length > 0
                  ? `Share with ${shareDoctorIds.length} ${
                      shareDoctorIds.length === 1 ? "Doctor" : "Doctors"
                    }`
                  : "Save (Unshare All)"}
              </button>
            </div>
          </form>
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

      {printableDocProps &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="cs-print-portal" aria-hidden="true">
            <HandoverDocument {...printableDocProps} />
          </div>,
          document.body
        )}
    </div>
  );
}

export default HandoverSummaries;
