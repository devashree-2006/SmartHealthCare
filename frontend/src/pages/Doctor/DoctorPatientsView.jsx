import { useCallback, useEffect, useMemo, useState } from "react";
import PageHeader from "../../components/PageHeader";
import AlertBox from "../../components/AlertBox";
import Modal from "../../components/Modal";
import {
  CheckCircleIcon,
  FileTextIcon,
  HeartPulseIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  UserIcon,
} from "../../components/Icons";
import {
  createMedicalRecord,
  createPrescription,
  dischargeAdmission,
  getAdmissions,
  getDoctorPatients,
  getMedicalRecords,
  getPrescriptions,
  updatePrescriptionStatus,
} from "../../services/careSyncApi";

const RECORD_TYPES = [
  "Consultation",
  "Lab Report",
  "Imaging",
  "Discharge Summary",
  "Other",
];

const emptyMed = () => ({
  name: "",
  dosage: "",
  frequency: "",
  duration: "",
  instructions: "",
});

export default function DoctorPatientsView({ doctor }) {
  const [patients, setPatients] = useState([]);
  const [admissions, setAdmissions] = useState([]);
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [records, setRecords] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [search, setSearch] = useState("");

  const [loadingList, setLoadingList] = useState(true);
  const [loadingClinical, setLoadingClinical] = useState(false);
  const [error, setError] = useState("");
  const [clinicalError, setClinicalError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const [showRecordModal, setShowRecordModal] = useState(false);
  const [showRxModal, setShowRxModal] = useState(false);
  const [savingRecord, setSavingRecord] = useState(false);
  const [savingRx, setSavingRx] = useState(false);
  const [dischargingId, setDischargingId] = useState("");
  const [dischargeModal, setDischargeModal] = useState(null);
  const [dischargeSummary, setDischargeSummary] = useState("");
  const [dischargeError, setDischargeError] = useState("");

  const [recordForm, setRecordForm] = useState({
    recordType: "Consultation",
    title: "",
    summary: "",
    diagnosis: "",
    details: "",
    bloodPressure: "",
    heartRate: "",
    temperature: "",
    oxygenSaturation: "",
    patientVisible: true,
  });

  const [rxForm, setRxForm] = useState({
    diagnosis: "",
    notes: "",
    medications: [emptyMed()],
  });

  const loadPatientsAndAdmissions = useCallback(async () => {
    setLoadingList(true);
    setError("");
    try {
      const [patData, admData] = await Promise.all([
        getDoctorPatients(),
        getAdmissions({ scope: "mine" }),
      ]);
      const patList = Array.isArray(patData) ? patData : [];
      setPatients(patList);
      setAdmissions(Array.isArray(admData) ? admData : []);
      setSelectedPatientId((prev) =>
        patList.some((p) => p._id === prev) ? prev : patList[0]?._id || ""
      );
    } catch (err) {
      setError(err.message || "Unable to load your assigned patients.");
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getDoctorPatients(), getAdmissions({ scope: "mine" })])
      .then(([patData, admData]) => {
        if (cancelled) return;
        const patList = Array.isArray(patData) ? patData : [];
        setPatients(patList);
        setAdmissions(Array.isArray(admData) ? admData : []);
        setSelectedPatientId((prev) =>
          patList.some((p) => p._id === prev) ? prev : patList[0]?._id || ""
        );
        setError("");
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || "Unable to load your assigned patients.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingList(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadPatientClinical = useCallback(async (patientId) => {
    if (!patientId) {
      setRecords([]);
      setPrescriptions([]);
      return;
    }
    setLoadingClinical(true);
    setClinicalError("");
    try {
      const [recs, rxs] = await Promise.all([
        getMedicalRecords({ patientId }),
        getPrescriptions({ patientId }),
      ]);
      setRecords(Array.isArray(recs) ? recs : []);
      setPrescriptions(Array.isArray(rxs) ? rxs : []);
    } catch (err) {
      setClinicalError(err.message || "Unable to load patient clinical chart.");
    } finally {
      setLoadingClinical(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedPatientId) return undefined;
    let cancelled = false;
    Promise.all([
      getMedicalRecords({ patientId: selectedPatientId }),
      getPrescriptions({ patientId: selectedPatientId }),
    ])
      .then(([recs, rxs]) => {
        if (cancelled) return;
        setRecords(Array.isArray(recs) ? recs : []);
        setPrescriptions(Array.isArray(rxs) ? rxs : []);
        setClinicalError("");
      })
      .catch((err) => {
        if (!cancelled) {
          setClinicalError(err.message || "Unable to load patient clinical chart.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedPatientId]);

  const filteredPatients = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter((p) =>
      `${p.fullName} ${p.patientCode} ${p.bloodGroup} ${p.phone}`
        .toLowerCase()
        .includes(q)
    );
  }, [patients, search]);

  const selectedPatient =
    patients.find((p) => p._id === selectedPatientId) || null;

  const activeAdmissions = admissions.filter((adm) => adm.status === "Admitted");

  const handleCreateRecord = async (event) => {
    event.preventDefault();
    if (!selectedPatient) return;
    setClinicalError("");
    setSuccessMsg("");
    setSavingRecord(true);
    try {
      await createMedicalRecord({
        patientId: selectedPatient._id,
        departmentName: doctor?.specialization || "",
        recordType: recordForm.recordType,
        title: recordForm.title.trim(),
        summary: recordForm.summary.trim(),
        diagnosis: recordForm.diagnosis.trim(),
        details: recordForm.details.trim(),
        vitals: {
          bloodPressure: recordForm.bloodPressure.trim(),
          heartRate: recordForm.heartRate.trim(),
          temperature: recordForm.temperature.trim(),
          oxygenSaturation: recordForm.oxygenSaturation.trim(),
        },
        patientVisible: recordForm.patientVisible,
      });
      setShowRecordModal(false);
      setRecordForm({
        recordType: "Consultation",
        title: "",
        summary: "",
        diagnosis: "",
        details: "",
        bloodPressure: "",
        heartRate: "",
        temperature: "",
        oxygenSaturation: "",
        patientVisible: true,
      });
      setSuccessMsg(`Medical record added for ${selectedPatient.fullName}.`);
      await loadPatientClinical(selectedPatient._id);
    } catch (err) {
      setClinicalError(err.message || "Unable to save medical record.");
    } finally {
      setSavingRecord(false);
    }
  };

  const handleCreatePrescription = async (event) => {
    event.preventDefault();
    if (!selectedPatient) return;
    const validMeds = rxForm.medications.filter((m) => m.name.trim());
    if (!rxForm.diagnosis.trim() || validMeds.length === 0) {
      setClinicalError("Diagnosis and at least one medication name are required.");
      return;
    }
    setClinicalError("");
    setSuccessMsg("");
    setSavingRx(true);
    try {
      await createPrescription({
        patientId: selectedPatient._id,
        diagnosis: rxForm.diagnosis.trim(),
        notes: rxForm.notes.trim(),
        medications: validMeds,
      });
      setShowRxModal(false);
      setRxForm({ diagnosis: "", notes: "", medications: [emptyMed()] });
      setSuccessMsg(`Prescription issued for ${selectedPatient.fullName}.`);
      await loadPatientClinical(selectedPatient._id);
    } catch (err) {
      setClinicalError(err.message || "Unable to issue prescription.");
    } finally {
      setSavingRx(false);
    }
  };

  const handleUpdateRxStatus = async (rxId, status) => {
    setClinicalError("");
    try {
      const updated = await updatePrescriptionStatus(rxId, status);
      setPrescriptions((prev) =>
        prev.map((item) =>
          item._id === rxId ? { ...item, status: updated.status } : item
        )
      );
      setSuccessMsg(`Prescription updated to ${status}.`);
    } catch (err) {
      setClinicalError(err.message || "Unable to update prescription status.");
    }
  };

  const openDischargeModal = (admission) => {
    setDischargeError("");
    setDischargeSummary("Stable condition on discharge; follow-up advised.");
    setDischargeModal(admission);
  };

  const handleDischarge = async (event) => {
    event.preventDefault();
    if (!dischargeModal) return;
    if (!dischargeSummary.trim()) {
      setDischargeError("Please provide a brief discharge summary.");
      return;
    }
    setDischargingId(dischargeModal._id);
    setDischargeError("");
    setError("");
    setSuccessMsg("");
    try {
      await dischargeAdmission(dischargeModal._id, {
        dischargeSummary: dischargeSummary.trim(),
      });
      setSuccessMsg(
        `Discharged ${dischargeModal.patientId?.fullName || "patient"} and released bed ${
          dischargeModal.bedNumber
        }.`
      );
      setDischargeModal(null);
      setDischargeSummary("");
      await loadPatientsAndAdmissions();
    } catch (err) {
      setDischargeError(err.message || "Unable to discharge admission.");
    } finally {
      setDischargingId("");
    }
  };

  return (
    <div className="cs-stack">
      <PageHeader
        eyebrow="DOCTOR WORKSPACE · CLINICAL CHARTS"
        title="Assigned Patients, Records & Prescriptions"
        subtitle="Manage medical records, issue prescriptions, and oversee admitted inpatients assigned to your care."
        actions={
          <button
            type="button"
            className="cs-btn cs-btn--secondary"
            onClick={loadPatientsAndAdmissions}
            disabled={loadingList}
          >
            <RefreshIcon size={16} />
            <span>{loadingList ? "Refreshing..." : "Refresh Patients"}</span>
          </button>
        }
      />

      {error && (
        <AlertBox
          tone="danger"
          message={error}
          actionLabel="Retry"
          onAction={loadPatientsAndAdmissions}
        />
      )}
      {successMsg && (
        <AlertBox
          tone="success"
          message={successMsg}
          onDismiss={() => setSuccessMsg("")}
        />
      )}

      {activeAdmissions.length > 0 && (
        <section className="cs-panel">
          <div className="cs-panel__header">
            <div>
              <h2>Active Inpatient Admissions ({activeAdmissions.length})</h2>
              <p>Inpatients currently under your attending care.</p>
            </div>
          </div>
          <div className="cs-grid-2">
            {activeAdmissions.map((adm) => (
              <article key={adm._id} className="cs-list-card">
                <div className="cs-list-card__top">
                  <div>
                    <span className="cs-eyebrow">{adm.admissionCode}</span>
                    <strong>{adm.patientId?.fullName || "Patient"}</strong>
                    <p className="cs-muted">
                      Bed {adm.bedNumber} · {adm.wardId?.name || "Ward"} ·{" "}
                      {adm.admissionReason}
                    </p>
                  </div>
                  <span className="cs-badge cs-badge--info">{adm.priority}</span>
                </div>
                <div className="cs-form-actions" style={{ marginTop: 10 }}>
                  <button
                    type="button"
                    className="cs-btn cs-btn--secondary cs-btn--sm"
                    onClick={() => setSelectedPatientId(adm.patientId?._id || "")}
                  >
                    Open Chart
                  </button>
                  <button
                    type="button"
                    className="cs-btn cs-btn--primary cs-btn--sm"
                    disabled={dischargingId === adm._id}
                    onClick={() => openDischargeModal(adm)}
                  >
                    <CheckCircleIcon size={14} />
                    <span>
                      {dischargingId === adm._id ? "Discharging..." : "Discharge"}
                    </span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      <div className="cs-grid-split">
        <section className="cs-panel">
          <div className="cs-panel__header">
            <div>
              <h2>My Patients ({filteredPatients.length})</h2>
              <p>Patients linked by appointments or admissions.</p>
            </div>
            <UserIcon size={18} />
          </div>

          <div className="cs-search-wrap" style={{ marginBottom: 12 }}>
            <SearchIcon size={16} />
            <input
              type="search"
              className="cs-input"
              placeholder="Search patient name or code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {loadingList ? (
            <p className="cs-muted">Loading assigned patients...</p>
          ) : filteredPatients.length === 0 ? (
            <div className="cs-empty-state">
              <strong>No patients found</strong>
              <p>Patients with appointments or admissions under your care appear here.</p>
            </div>
          ) : (
            <div className="cs-stack">
              {filteredPatients.map((pat) => (
                <button
                  key={pat._id}
                  type="button"
                  className={`cs-list-card ${
                    selectedPatientId === pat._id ? "is-selected" : ""
                  }`}
                  style={{
                    textAlign: "left",
                    cursor: "pointer",
                    borderColor:
                      selectedPatientId === pat._id
                        ? "var(--cs-primary, #0f766e)"
                        : undefined,
                  }}
                  onClick={() => setSelectedPatientId(pat._id)}
                >
                  <div className="cs-list-card__top">
                    <div>
                      <strong>{pat.fullName}</strong>
                      <p className="cs-muted">
                        {pat.patientCode || "PAT"} · {pat.age ? `${pat.age} yrs` : ""}{" "}
                        {pat.gender || ""}
                      </p>
                    </div>
                    {pat.bloodGroup && (
                      <span className="cs-badge cs-badge--info">{pat.bloodGroup}</span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="cs-panel">
          {!selectedPatient ? (
            <div className="cs-empty-state">
              <strong>Select a patient</strong>
              <p>Choose an assigned patient on the left to inspect or update charts.</p>
            </div>
          ) : (
            <div className="cs-stack">
              <div className="cs-panel__header">
                <div>
                  <span className="cs-eyebrow">
                    {selectedPatient.patientCode || "PATIENT CHART"}
                  </span>
                  <h2>{selectedPatient.fullName}</h2>
                  <p>
                    {selectedPatient.age ? `Age ${selectedPatient.age}` : "Age —"} ·{" "}
                    {selectedPatient.gender || "Gender —"} · Blood Group{" "}
                    {selectedPatient.bloodGroup || "—"} ·{" "}
                    {selectedPatient.phone || "No phone"}
                  </p>
                </div>
                <div className="cs-form-actions">
                  <button
                    type="button"
                    className="cs-btn cs-btn--secondary cs-btn--sm"
                    onClick={() => setShowRecordModal(true)}
                  >
                    <PlusIcon size={14} />
                    <span>Add Record</span>
                  </button>
                  <button
                    type="button"
                    className="cs-btn cs-btn--primary cs-btn--sm"
                    onClick={() => setShowRxModal(true)}
                  >
                    <HeartPulseIcon size={14} />
                    <span>Prescribe</span>
                  </button>
                </div>
              </div>

              {selectedPatient.medicalHistory && (
                <AlertBox
                  tone="info"
                  title="Patient Medical History"
                  message={selectedPatient.medicalHistory}
                />
              )}

              {clinicalError && (
                <AlertBox
                  tone="danger"
                  message={clinicalError}
                  onDismiss={() => setClinicalError("")}
                />
              )}

              {loadingClinical ? (
                <p className="cs-muted">Loading clinical records and prescriptions...</p>
              ) : (
                <>
                  <div>
                    <h3 style={{ marginBottom: 8 }}>
                      <FileTextIcon size={16} /> Medical Records ({records.length})
                    </h3>
                    {records.length === 0 ? (
                      <p className="cs-muted">No medical records recorded yet.</p>
                    ) : (
                      <div className="cs-stack">
                        {records.map((rec) => (
                          <article key={rec._id} className="cs-list-card">
                            <div className="cs-list-card__top">
                              <div>
                                <strong>{rec.title}</strong>
                                <p className="cs-muted">
                                  {rec.recordCode} · {rec.recordType} ·{" "}
                                  {new Date(
                                    rec.recordedAt || rec.createdAt
                                  ).toLocaleDateString()}
                                </p>
                              </div>
                              <span className="cs-badge cs-badge--info">
                                {rec.doctorId?.name || "Clinician"}
                              </span>
                            </div>
                            <p>{rec.summary}</p>
                            {rec.diagnosis && (
                              <p className="cs-muted">
                                <strong>Diagnosis:</strong> {rec.diagnosis}
                              </p>
                            )}
                          </article>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 style={{ marginBottom: 8 }}>
                      <HeartPulseIcon size={16} /> Prescriptions ({prescriptions.length})
                    </h3>
                    {prescriptions.length === 0 ? (
                      <p className="cs-muted">No prescriptions issued yet.</p>
                    ) : (
                      <div className="cs-stack">
                        {prescriptions.map((rx) => (
                          <article key={rx._id} className="cs-list-card">
                            <div className="cs-list-card__top">
                              <div>
                                <strong>
                                  {rx.prescriptionCode} · {rx.diagnosis}
                                </strong>
                                <p className="cs-muted">
                                  Issued by {rx.doctorId?.name || "Doctor"} on{" "}
                                  {new Date(
                                    rx.prescribedAt || rx.createdAt
                                  ).toLocaleDateString()}
                                </p>
                              </div>
                              <span
                                className={`cs-badge ${
                                  rx.status === "Active"
                                    ? "cs-badge--success"
                                    : "cs-badge--neutral"
                                }`}
                              >
                                {rx.status}
                              </span>
                            </div>
                            <ul style={{ margin: "8px 0 0 18px" }}>
                              {(rx.medications || []).map((m, idx) => (
                                <li key={idx}>
                                  <strong>{m.name}</strong> — {m.dosage}, {m.frequency} (
                                  {m.duration})
                                </li>
                              ))}
                            </ul>
                            {rx.status === "Active" && (
                              <div className="cs-form-actions" style={{ marginTop: 10 }}>
                                <button
                                  type="button"
                                  className="cs-btn cs-btn--secondary cs-btn--sm"
                                  onClick={() =>
                                    handleUpdateRxStatus(rx._id, "Completed")
                                  }
                                >
                                  Mark Completed
                                </button>
                                <button
                                  type="button"
                                  className="cs-btn cs-btn--ghost cs-btn--sm"
                                  onClick={() =>
                                    handleUpdateRxStatus(rx._id, "Discontinued")
                                  }
                                >
                                  Discontinue
                                </button>
                              </div>
                            )}
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </section>
      </div>

      <Modal
        open={showRecordModal}
        onClose={() => setShowRecordModal(false)}
        eyebrow={selectedPatient?.patientCode}
        title="Add Medical Record"
        subtitle={`Patient: ${selectedPatient?.fullName || ""}`}
      >
        <form className="cs-form" onSubmit={handleCreateRecord}>
          <div className="cs-form-grid">
            <div className="cs-field">
              <label htmlFor="mr-type">Record Type *</label>
              <select
                id="mr-type"
                className="cs-select"
                value={recordForm.recordType}
                onChange={(e) =>
                  setRecordForm((p) => ({ ...p, recordType: e.target.value }))
                }
              >
                {RECORD_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="cs-field">
              <label htmlFor="mr-title">Title *</label>
              <input
                id="mr-title"
                className="cs-input"
                value={recordForm.title}
                onChange={(e) =>
                  setRecordForm((p) => ({ ...p, title: e.target.value }))
                }
                placeholder="e.g. Cardiology Follow-up"
                required
              />
            </div>
            <div className="cs-field cs-field--full">
              <label htmlFor="mr-summary">Clinical Summary *</label>
              <textarea
                id="mr-summary"
                rows={2}
                className="cs-textarea"
                value={recordForm.summary}
                onChange={(e) =>
                  setRecordForm((p) => ({ ...p, summary: e.target.value }))
                }
                required
              />
            </div>
            <div className="cs-field cs-field--full">
              <label htmlFor="mr-diagnosis">Diagnosis</label>
              <input
                id="mr-diagnosis"
                className="cs-input"
                value={recordForm.diagnosis}
                onChange={(e) =>
                  setRecordForm((p) => ({ ...p, diagnosis: e.target.value }))
                }
              />
            </div>
            <div className="cs-field">
              <label htmlFor="mr-bp">Blood Pressure</label>
              <input
                id="mr-bp"
                className="cs-input"
                placeholder="120/80 mmHg"
                value={recordForm.bloodPressure}
                onChange={(e) =>
                  setRecordForm((p) => ({ ...p, bloodPressure: e.target.value }))
                }
              />
            </div>
            <div className="cs-field">
              <label htmlFor="mr-hr">Heart Rate</label>
              <input
                id="mr-hr"
                className="cs-input"
                placeholder="74 bpm"
                value={recordForm.heartRate}
                onChange={(e) =>
                  setRecordForm((p) => ({ ...p, heartRate: e.target.value }))
                }
              />
            </div>
            <div className="cs-field cs-field--full">
              <label htmlFor="mr-details">Additional Notes</label>
              <textarea
                id="mr-details"
                rows={2}
                className="cs-textarea"
                value={recordForm.details}
                onChange={(e) =>
                  setRecordForm((p) => ({ ...p, details: e.target.value }))
                }
              />
            </div>
          </div>
          <div className="cs-form-actions">
            <button
              type="button"
              className="cs-btn cs-btn--secondary"
              onClick={() => setShowRecordModal(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="cs-btn cs-btn--primary"
              disabled={savingRecord}
            >
              {savingRecord ? "Saving..." : "Save Medical Record"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={showRxModal}
        onClose={() => setShowRxModal(false)}
        eyebrow={selectedPatient?.patientCode}
        title="Issue Prescription"
        subtitle={`Patient: ${selectedPatient?.fullName || ""}`}
      >
        <form className="cs-form" onSubmit={handleCreatePrescription}>
          <div className="cs-field">
            <label htmlFor="rx-diagnosis">Diagnosis *</label>
            <input
              id="rx-diagnosis"
              className="cs-input"
              value={rxForm.diagnosis}
              onChange={(e) =>
                setRxForm((p) => ({ ...p, diagnosis: e.target.value }))
              }
              required
            />
          </div>

          {rxForm.medications.map((med, idx) => (
            <div key={idx} className="cs-list-card">
              <div className="cs-form-grid">
                <div className="cs-field">
                  <label>Medication Name *</label>
                  <input
                    className="cs-input"
                    value={med.name}
                    onChange={(e) =>
                      setRxForm((p) => ({
                        ...p,
                        medications: p.medications.map((m, i) =>
                          i === idx ? { ...m, name: e.target.value } : m
                        ),
                      }))
                    }
                    required
                  />
                </div>
                <div className="cs-field">
                  <label>Dosage</label>
                  <input
                    className="cs-input"
                    placeholder="500 mg"
                    value={med.dosage}
                    onChange={(e) =>
                      setRxForm((p) => ({
                        ...p,
                        medications: p.medications.map((m, i) =>
                          i === idx ? { ...m, dosage: e.target.value } : m
                        ),
                      }))
                    }
                  />
                </div>
                <div className="cs-field">
                  <label>Frequency</label>
                  <input
                    className="cs-input"
                    placeholder="Twice daily"
                    value={med.frequency}
                    onChange={(e) =>
                      setRxForm((p) => ({
                        ...p,
                        medications: p.medications.map((m, i) =>
                          i === idx ? { ...m, frequency: e.target.value } : m
                        ),
                      }))
                    }
                  />
                </div>
                <div className="cs-field">
                  <label>Duration</label>
                  <input
                    className="cs-input"
                    placeholder="7 days"
                    value={med.duration}
                    onChange={(e) =>
                      setRxForm((p) => ({
                        ...p,
                        medications: p.medications.map((m, i) =>
                          i === idx ? { ...m, duration: e.target.value } : m
                        ),
                      }))
                    }
                  />
                </div>
              </div>
            </div>
          ))}

          <button
            type="button"
            className="cs-btn cs-btn--secondary cs-btn--sm"
            onClick={() =>
              setRxForm((p) => ({
                ...p,
                medications: [...p.medications, emptyMed()],
              }))
            }
          >
            <PlusIcon size={14} />
            <span>Add Another Medication</span>
          </button>

          <div className="cs-field">
            <label htmlFor="rx-notes">Notes</label>
            <textarea
              id="rx-notes"
              rows={2}
              className="cs-textarea"
              value={rxForm.notes}
              onChange={(e) => setRxForm((p) => ({ ...p, notes: e.target.value }))}
            />
          </div>

          <div className="cs-form-actions">
            <button
              type="button"
              className="cs-btn cs-btn--secondary"
              onClick={() => setShowRxModal(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="cs-btn cs-btn--primary"
              disabled={savingRx}
            >
              {savingRx ? "Issuing..." : "Issue Prescription"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(dischargeModal)}
        onClose={() => {
          if (!dischargingId) {
            setDischargeModal(null);
            setDischargeError("");
          }
        }}
        eyebrow={dischargeModal?.admissionCode || "INPATIENT DISCHARGE"}
        title={`Discharge · ${dischargeModal?.patientId?.fullName || "Patient"}`}
        subtitle={`Bed ${dischargeModal?.bedNumber || ""} will be released back to Available status.`}
        size="sm"
      >
        <form className="cs-form" onSubmit={handleDischarge}>
          {dischargeError && (
            <AlertBox
              tone="danger"
              message={dischargeError}
              onDismiss={() => setDischargeError("")}
            />
          )}
          <div className="cs-field">
            <label htmlFor="doc-discharge-summary">Discharge Summary *</label>
            <textarea
              id="doc-discharge-summary"
              rows={3}
              className="cs-textarea"
              value={dischargeSummary}
              onChange={(e) => setDischargeSummary(e.target.value)}
              placeholder="Summary of clinical course, medications, and follow-up instructions"
              required
            />
          </div>
          <div className="cs-modal__actions">
            <button
              type="button"
              className="cs-btn cs-btn--secondary"
              disabled={Boolean(dischargingId)}
              onClick={() => {
                setDischargeModal(null);
                setDischargeError("");
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="cs-btn cs-btn--primary"
              disabled={Boolean(dischargingId)}
            >
              {dischargingId ? "Discharging..." : "Confirm Discharge"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
