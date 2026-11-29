import { useCallback, useEffect, useMemo, useState } from "react";
import PageHeader from "../../components/PageHeader";
import AlertBox from "../../components/AlertBox";
import Modal from "../../components/Modal";
import {
  BedIcon,
  CalendarIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  UsersIcon,
} from "../../components/Icons";
import { getBeds } from "../../services/adminApi";
import {
  createAdmission,
  createAppointment,
  createNotification,
  dischargeAdmission,
  getAdmissions,
  getAllAppointments,
  getDoctorDirectory,
  getEmergencyAlerts,
  getFeedback,
  getPatients,
  registerPatientByStaff,
  reviewFeedback,
  transferAdmissionBed,
  updateAppointmentStatus,
  updateBedStatus,
  updateEmergencyAlertStatus,
  updatePatientByStaff,
} from "../../services/careSyncApi";

const APPT_STATUSES = ["Waiting", "Confirmed", "Completed", "Rejected", "Cancelled"];

const badgeTone = (status) => {
  switch (status) {
    case "Confirmed":
    case "Completed":
    case "Resolved":
    case "Reviewed":
    case "Available":
      return "cs-badge--success";
    case "Waiting":
    case "Submitted":
    case "Acknowledged":
    case "Maintenance":
      return "cs-badge--warning";
    case "Active":
    case "Rejected":
    case "Cancelled":
    case "Occupied":
      return "cs-badge--danger";
    default:
      return "cs-badge--info";
  }
};

export default function ClinicalOperationsView({
  role = "staff",
  initialTab = "patients",
}) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [admissions, setAdmissions] = useState([]);
  const [beds, setBeds] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [feedbackItems, setFeedbackItems] = useState([]);

  const [patientSearch, setPatientSearch] = useState("");
  const [apptStatusFilter, setApptStatusFilter] = useState("All");

  // Modals
  const [patientModal, setPatientModal] = useState(null);
  const [apptModal, setApptModal] = useState(false);
  const [apptForm, setApptForm] = useState(() => ({
    patientId: "",
    doctorId: "",
    appointmentDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    appointmentTime: "10:00",
    type: "Consultation",
    reason: "",
  }));

  const [admitModal, setAdmitModal] = useState(false);
  const [admitForm, setAdmitForm] = useState({
    patientId: "",
    attendingDoctorId: "",
    bedId: "",
    admissionReason: "",
    diagnosis: "",
    priority: "Urgent",
  });

  const [transferModal, setTransferModal] = useState(null);
  const [transferBedId, setTransferBedId] = useState("");
  const [transferNote, setTransferNote] = useState("");
  const [dischargeModal, setDischargeModal] = useState(null);
  const [dischargeSummary, setDischargeSummary] = useState("");
  const [reviewModal, setReviewModal] = useState(null);
  const [reviewNotes, setReviewNotes] = useState("");
  const [modalError, setModalError] = useState("");

  const [noticeForm, setNoticeForm] = useState({
    title: "",
    message: "",
    type: "info",
    targetRole: "all",
  });
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [pats, docs, appts, adms, bedList, emAlerts, fbs] = await Promise.all([
        getPatients(),
        getDoctorDirectory(),
        getAllAppointments(),
        getAdmissions(),
        getBeds(),
        getEmergencyAlerts(),
        getFeedback(),
      ]);

      setPatients(Array.isArray(pats) ? pats : []);
      setDoctors(Array.isArray(docs) ? docs : []);
      setAppointments(Array.isArray(appts) ? appts : []);
      setAdmissions(Array.isArray(adms) ? adms : []);
      setBeds(Array.isArray(bedList) ? bedList : []);
      setAlerts(Array.isArray(emAlerts) ? emAlerts : []);
      setFeedbackItems(Array.isArray(fbs) ? fbs : []);
    } catch (err) {
      setError(err.message || "Unable to load hospital operations data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getPatients(),
      getDoctorDirectory(),
      getAllAppointments(),
      getAdmissions(),
      getBeds(),
      getEmergencyAlerts(),
      getFeedback(),
    ])
      .then(([pats, docs, appts, adms, bedList, emAlerts, fbs]) => {
        if (cancelled) return;
        setPatients(Array.isArray(pats) ? pats : []);
        setDoctors(Array.isArray(docs) ? docs : []);
        setAppointments(Array.isArray(appts) ? appts : []);
        setAdmissions(Array.isArray(adms) ? adms : []);
        setBeds(Array.isArray(bedList) ? bedList : []);
        setAlerts(Array.isArray(emAlerts) ? emAlerts : []);
        setFeedbackItems(Array.isArray(fbs) ? fbs : []);
        setError("");
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || "Unable to load hospital operations data.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredPatients = useMemo(() => {
    const q = patientSearch.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter((p) =>
      `${p.fullName} ${p.email} ${p.patientCode} ${p.phone}`
        .toLowerCase()
        .includes(q)
    );
  }, [patients, patientSearch]);

  const filteredAppointments = useMemo(() => {
    if (apptStatusFilter === "All") return appointments;
    return appointments.filter((a) => a.status === apptStatusFilter);
  }, [appointments, apptStatusFilter]);

  const availableBeds = beds.filter((b) => b.status === "Available");

  const handleSavePatient = async (event) => {
    event.preventDefault();
    if (!patientModal) return;
    setSaving(true);
    setModalError("");
    setError("");
    setSuccess("");
    try {
      const payload = {
        fullName: patientModal.fullName.trim(),
        phone: patientModal.phone.trim(),
        gender: patientModal.gender,
        bloodGroup: patientModal.bloodGroup.trim(),
        address: patientModal.address.trim(),
        medicalHistory: patientModal.medicalHistory.trim(),
      };
      if (patientModal.age !== "") {
        payload.age = Number(patientModal.age);
      }

      if (patientModal.mode === "create") {
        await registerPatientByStaff({
          ...payload,
          email: patientModal.email.trim(),
          password: patientModal.password,
        });
        setSuccess(`Registered new patient ${payload.fullName}.`);
      } else {
        await updatePatientByStaff(patientModal._id, payload);
        setSuccess(`Updated patient record for ${payload.fullName}.`);
      }
      setPatientModal(null);
      await loadAll();
    } catch (err) {
      setModalError(err.message || "Unable to save patient record.");
    } finally {
      setSaving(false);
    }
  };

  const handleBookAppointment = async (event) => {
    event.preventDefault();
    setSaving(true);
    setModalError("");
    setError("");
    setSuccess("");
    try {
      await createAppointment(apptForm);
      setApptModal(false);
      setSuccess("Appointment scheduled successfully.");
      await loadAll();
    } catch (err) {
      setModalError(err.message || "Unable to schedule appointment.");
    } finally {
      setSaving(false);
    }
  };

  const handleApptStatus = async (id, status) => {
    setError("");
    try {
      await updateAppointmentStatus(id, { status });
      setAppointments((prev) =>
        prev.map((a) => (a._id === id ? { ...a, status } : a))
      );
      setSuccess(`Appointment updated to ${status}.`);
    } catch (err) {
      setError(err.message || "Unable to update appointment status.");
    }
  };

  const handleAdmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setModalError("");
    setError("");
    setSuccess("");
    try {
      await createAdmission(admitForm);
      setAdmitModal(false);
      setAdmitForm({
        patientId: "",
        attendingDoctorId: "",
        bedId: "",
        admissionReason: "",
        diagnosis: "",
        priority: "Urgent",
      });
      setSuccess("Patient admitted and bed allocated atomically.");
      await loadAll();
    } catch (err) {
      setModalError(err.message || "Unable to complete admission.");
    } finally {
      setSaving(false);
    }
  };

  const handleTransferBed = async (event) => {
    event.preventDefault();
    if (!transferModal || !transferBedId) return;
    setSaving(true);
    setModalError("");
    setError("");
    setSuccess("");
    try {
      await transferAdmissionBed(transferModal._id, {
        newBedId: transferBedId,
        note: transferNote.trim(),
      });
      setTransferModal(null);
      setTransferBedId("");
      setTransferNote("");
      setSuccess("Patient transferred to new bed.");
      await loadAll();
    } catch (err) {
      setModalError(err.message || "Unable to transfer bed.");
    } finally {
      setSaving(false);
    }
  };

  const openDischargeModal = (admission) => {
    setModalError("");
    setDischargeSummary("Discharged in stable condition.");
    setDischargeModal(admission);
  };

  const handleDischarge = async (event) => {
    event.preventDefault();
    if (!dischargeModal) return;
    setSaving(true);
    setModalError("");
    setError("");
    setSuccess("");
    try {
      await dischargeAdmission(dischargeModal._id, {
        dischargeSummary: dischargeSummary.trim(),
      });
      setSuccess(
        `Discharged ${dischargeModal.patientId?.fullName || "patient"} and freed bed.`
      );
      setDischargeModal(null);
      setDischargeSummary("");
      await loadAll();
    } catch (err) {
      setModalError(err.message || "Unable to discharge admission.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleBedMaintenance = async (bed) => {
    const nextStatus = bed.status === "Maintenance" ? "Available" : "Maintenance";
    setError("");
    try {
      await updateBedStatus(bed._id, nextStatus);
      setSuccess(`Bed ${bed.bedNumber} set to ${nextStatus}.`);
      await loadAll();
    } catch (err) {
      setError(err.message || "Unable to update bed status.");
    }
  };

  const handleEmergencyStatus = async (alertId, status) => {
    setError("");
    try {
      const updated = await updateEmergencyAlertStatus(alertId, status);
      setAlerts((prev) =>
        prev.map((item) => (item._id === alertId ? { ...item, ...updated } : item))
      );
      setSuccess(`Emergency alert marked as ${status}.`);
    } catch (err) {
      setError(err.message || "Unable to update emergency alert.");
    }
  };

  const openReviewModal = (item) => {
    setModalError("");
    setReviewNotes(
      item.adminNotes || "Reviewed and shared with CareSync leadership."
    );
    setReviewModal(item);
  };

  const handleReviewFeedback = async (event) => {
    event.preventDefault();
    if (!reviewModal) return;
    setSaving(true);
    setModalError("");
    setError("");
    try {
      const updated = await reviewFeedback(reviewModal._id, {
        status: "Reviewed",
        adminNotes: reviewNotes.trim(),
      });
      setFeedbackItems((prev) =>
        prev.map((fb) =>
          fb._id === reviewModal._id ? { ...fb, ...updated } : fb
        )
      );
      setReviewModal(null);
      setReviewNotes("");
      setSuccess("Feedback marked as Reviewed.");
    } catch (err) {
      setModalError(err.message || "Unable to review feedback.");
    } finally {
      setSaving(false);
    }
  };

  const handleSendNotification = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await createNotification(noticeForm);
      setNoticeForm({
        title: "",
        message: "",
        type: "info",
        targetRole: "all",
      });
      setSuccess("Notification broadcast saved and delivered.");
    } catch (err) {
      setError(err.message || "Unable to publish notification.");
    } finally {
      setSaving(false);
    }
  };

  const activeAlertCount = alerts.filter((a) => a.status === "Active").length;

  return (
    <div className="cs-stack">
      <PageHeader
        eyebrow={`${role.toUpperCase()} PORTAL · HOSPITAL OPERATIONS`}
        title="Patient, Admission & Triage Desk"
        subtitle="Manage patient registrations, appointments, inpatient admissions, emergency alerts, feedback, and broadcasts."
        actions={
          <button
            type="button"
            className="cs-btn cs-btn--secondary"
            onClick={loadAll}
            disabled={loading}
          >
            <RefreshIcon size={16} />
            <span>{loading ? "Refreshing..." : "Refresh All"}</span>
          </button>
        }
      />

      {error && (
        <AlertBox tone="danger" message={error} onDismiss={() => setError("")} />
      )}
      {success && (
        <AlertBox tone="success" message={success} onDismiss={() => setSuccess("")} />
      )}

      <div className="cs-filter-pills">
        <button
          type="button"
          className={`cs-filter-pill ${activeTab === "patients" ? "is-active" : ""}`}
          onClick={() => setActiveTab("patients")}
        >
          Patients & Appointments ({patients.length} / {appointments.length})
        </button>
        <button
          type="button"
          className={`cs-filter-pill ${activeTab === "admissions" ? "is-active" : ""}`}
          onClick={() => setActiveTab("admissions")}
        >
          Admissions & Beds (
          {admissions.filter((a) => a.status === "Admitted").length} active)
        </button>
        <button
          type="button"
          className={`cs-filter-pill ${activeTab === "alerts" ? "is-active" : ""}`}
          onClick={() => setActiveTab("alerts")}
        >
          Alerts & Feedback ({activeAlertCount} active alerts)
        </button>
      </div>

      {loading ? (
        <section className="cs-panel">
          <p className="cs-muted">Loading live CareSync operational records...</p>
        </section>
      ) : activeTab === "patients" ? (
        <div className="cs-grid-2">
          <section className="cs-panel">
            <div className="cs-panel__header">
              <div>
                <h2>Patient Directory ({filteredPatients.length})</h2>
                <p>Register walk-in patients or edit demographics.</p>
              </div>
              <button
                type="button"
                className="cs-btn cs-btn--primary cs-btn--sm"
                onClick={() =>
                  setPatientModal({
                    mode: "create",
                    fullName: "",
                    email: "",
                    password: "",
                    phone: "",
                    age: "",
                    gender: "Female",
                    bloodGroup: "O+",
                    address: "",
                    medicalHistory: "",
                  })
                }
              >
                <PlusIcon size={14} />
                <span>Register Patient</span>
              </button>
            </div>

            <div className="cs-search-wrap" style={{ marginBottom: 12 }}>
              <SearchIcon size={16} />
              <input
                type="search"
                className="cs-input"
                placeholder="Search name, code, email, phone..."
                value={patientSearch}
                onChange={(e) => setPatientSearch(e.target.value)}
              />
            </div>

            {filteredPatients.length === 0 ? (
              <div className="cs-empty-state">
                <strong>No patients match your search</strong>
              </div>
            ) : (
              <div className="cs-stack">
                {filteredPatients.slice(0, 12).map((pat) => (
                  <article key={pat._id} className="cs-list-card">
                    <div className="cs-list-card__top">
                      <div>
                        <span className="cs-eyebrow">{pat.patientCode || "PAT"}</span>
                        <strong>{pat.fullName}</strong>
                        <p className="cs-muted">
                          {pat.email} · {pat.phone || "No phone"} ·{" "}
                          {pat.bloodGroup || "Blood —"}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="cs-btn cs-btn--secondary cs-btn--sm"
                        onClick={() =>
                          setPatientModal({
                            mode: "edit",
                            _id: pat._id,
                            fullName: pat.fullName || "",
                            email: pat.email || "",
                            phone: pat.phone || "",
                            age:
                              pat.age !== undefined && pat.age !== null
                                ? String(pat.age)
                                : "",
                            gender: pat.gender || "",
                            bloodGroup: pat.bloodGroup || "",
                            address: pat.address || "",
                            medicalHistory: pat.medicalHistory || "",
                          })
                        }
                      >
                        <UsersIcon size={14} />
                        <span>Edit</span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="cs-panel">
            <div className="cs-panel__header">
              <div>
                <h2>Hospital Appointments ({filteredAppointments.length})</h2>
                <p>Schedule visits or update queue statuses.</p>
              </div>
              <button
                type="button"
                className="cs-btn cs-btn--primary cs-btn--sm"
                onClick={() => {
                  setApptForm((p) => ({
                    ...p,
                    patientId: p.patientId || patients[0]?._id || "",
                    doctorId: p.doctorId || doctors[0]?._id || "",
                  }));
                  setApptModal(true);
                }}
              >
                <CalendarIcon size={14} />
                <span>Schedule Visit</span>
              </button>
            </div>

            <div className="cs-filter-pills" style={{ marginBottom: 12 }}>
              {["All", ...APPT_STATUSES].map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`cs-filter-pill ${
                    apptStatusFilter === st ? "is-active" : ""
                  }`}
                  onClick={() => setApptStatusFilter(st)}
                >
                  {st}
                </button>
              ))}
            </div>

            {filteredAppointments.length === 0 ? (
              <div className="cs-empty-state">
                <strong>No appointments in this filter</strong>
              </div>
            ) : (
              <div className="cs-stack">
                {filteredAppointments.slice(0, 12).map((appt) => (
                  <article key={appt._id} className="cs-list-card">
                    <div className="cs-list-card__top">
                      <div>
                        <strong>
                          {appt.patientName} → {appt.doctorName}
                        </strong>
                        <p className="cs-muted">
                          {appt.appointmentDate} · {appt.appointmentTime} · {appt.type}
                        </p>
                      </div>
                      <span className={`cs-badge ${badgeTone(appt.status)}`}>
                        {appt.status}
                      </span>
                    </div>
                    <div className="cs-form-actions" style={{ marginTop: 8 }}>
                      <select
                        className="cs-select cs-select--compact"
                        value={appt.status}
                        onChange={(e) => handleApptStatus(appt._id, e.target.value)}
                      >
                        {APPT_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : activeTab === "admissions" ? (
        <div className="cs-grid-2">
          <section className="cs-panel">
            <div className="cs-panel__header">
              <div>
                <h2>Admissions & Bed Allocation ({admissions.length})</h2>
                <p>Atomic inpatient bed assignment, bed transfer, and discharge.</p>
              </div>
              <button
                type="button"
                className="cs-btn cs-btn--primary cs-btn--sm"
                onClick={() => {
                  setAdmitForm((p) => ({
                    ...p,
                    patientId: p.patientId || patients[0]?._id || "",
                    attendingDoctorId:
                      p.attendingDoctorId || doctors[0]?._id || "",
                    bedId: p.bedId || availableBeds[0]?._id || "",
                  }));
                  setAdmitModal(true);
                }}
              >
                <BedIcon size={14} />
                <span>Admit Patient</span>
              </button>
            </div>

            {admissions.length === 0 ? (
              <div className="cs-empty-state">
                <strong>No admissions recorded</strong>
              </div>
            ) : (
              <div className="cs-stack">
                {admissions.slice(0, 14).map((adm) => (
                  <article key={adm._id} className="cs-list-card">
                    <div className="cs-list-card__top">
                      <div>
                        <span className="cs-eyebrow">{adm.admissionCode}</span>
                        <strong>{adm.patientId?.fullName || "Patient"}</strong>
                        <p className="cs-muted">
                          Bed {adm.bedNumber} ·{" "}
                          {adm.attendingDoctorId?.name || "Attending Doctor"} ·{" "}
                          {adm.admissionReason}
                        </p>
                      </div>
                      <span
                        className={`cs-badge ${
                          adm.status === "Admitted"
                            ? "cs-badge--info"
                            : "cs-badge--success"
                        }`}
                      >
                        {adm.status}
                      </span>
                    </div>

                    {adm.status === "Admitted" && (
                      <div className="cs-form-actions" style={{ marginTop: 10 }}>
                        <button
                          type="button"
                          className="cs-btn cs-btn--secondary cs-btn--sm"
                          onClick={() => {
                            setModalError("");
                            setTransferModal(adm);
                            setTransferBedId(availableBeds[0]?._id || "");
                          }}
                        >
                          Transfer Bed
                        </button>
                        <button
                          type="button"
                          className="cs-btn cs-btn--primary cs-btn--sm"
                          onClick={() => openDischargeModal(adm)}
                        >
                          Discharge
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="cs-panel">
            <div className="cs-panel__header">
              <div>
                <h2>Bed Status Monitor ({beds.length})</h2>
                <p>{availableBeds.length} available · Toggle maintenance status.</p>
              </div>
            </div>

            <div className="cs-stack">
              {beds.slice(0, 18).map((bed) => (
                <article key={bed._id} className="cs-list-card">
                  <div className="cs-list-card__top">
                    <div>
                      <strong>
                        {bed.bedNumber} ({bed.type})
                      </strong>
                      <p className="cs-muted">
                        Ward: {bed.ward || bed.wardId?.name || "General"}
                        {bed.currentPatientId?.fullName
                          ? ` · Occupied by ${bed.currentPatientId.fullName}`
                          : ""}
                      </p>
                    </div>
                    <span className={`cs-badge ${badgeTone(bed.status)}`}>
                      {bed.status}
                    </span>
                  </div>
                  {bed.status !== "Occupied" && (
                    <div className="cs-form-actions" style={{ marginTop: 8 }}>
                      <button
                        type="button"
                        className="cs-btn cs-btn--ghost cs-btn--sm"
                        onClick={() => handleToggleBedMaintenance(bed)}
                      >
                        {bed.status === "Maintenance"
                          ? "Mark Available"
                          : "Mark Maintenance"}
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <div className="cs-grid-2">
          <section className="cs-panel">
            <div className="cs-panel__header">
              <div>
                <h2>Emergency Alerts ({alerts.length})</h2>
                <p>Acknowledge or resolve incoming urgent patient alerts.</p>
              </div>
            </div>
            {alerts.length === 0 ? (
              <div className="cs-empty-state">
                <strong>No emergency alerts</strong>
              </div>
            ) : (
              <div className="cs-stack">
                {alerts.map((al) => (
                  <article key={al._id} className="cs-list-card">
                    <div className="cs-list-card__top">
                      <div>
                        <strong>{al.emergencyType}</strong>
                        <p className="cs-muted">
                          {al.patientId?.fullName || "Patient"} · {al.location}
                        </p>
                      </div>
                      <span className={`cs-badge ${badgeTone(al.status)}`}>
                        {al.status}
                      </span>
                    </div>
                    <p>{al.details}</p>
                    {al.status !== "Resolved" && (
                      <div className="cs-form-actions" style={{ marginTop: 10 }}>
                        {al.status === "Active" && (
                          <button
                            type="button"
                            className="cs-btn cs-btn--secondary cs-btn--sm"
                            onClick={() =>
                              handleEmergencyStatus(al._id, "Acknowledged")
                            }
                          >
                            Acknowledge
                          </button>
                        )}
                        <button
                          type="button"
                          className="cs-btn cs-btn--primary cs-btn--sm"
                          onClick={() => handleEmergencyStatus(al._id, "Resolved")}
                        >
                          Resolve
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>

          <div className="cs-stack">
            <section className="cs-panel">
              <div className="cs-panel__header">
                <div>
                  <h2>Patient Feedback ({feedbackItems.length})</h2>
                  <p>Review comments and log response notes.</p>
                </div>
              </div>
              {feedbackItems.length === 0 ? (
                <div className="cs-empty-state">
                  <strong>No feedback records yet</strong>
                </div>
              ) : (
                <div className="cs-stack">
                  {feedbackItems.slice(0, 8).map((fb) => (
                    <article key={fb._id} className="cs-list-card">
                      <div className="cs-list-card__top">
                        <div>
                          <strong>
                            {fb.patientId?.fullName || "Patient"} · {fb.category} (
                            {fb.rating}/5)
                          </strong>
                          <p>{fb.comment}</p>
                        </div>
                        <span className={`cs-badge ${badgeTone(fb.status)}`}>
                          {fb.status}
                        </span>
                      </div>
                      <div className="cs-form-actions" style={{ marginTop: 8 }}>
                        <button
                          type="button"
                          className="cs-btn cs-btn--secondary cs-btn--sm"
                          onClick={() => openReviewModal(fb)}
                        >
                          {fb.status === "Reviewed" ? "Edit Note" : "Mark Reviewed"}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section className="cs-panel">
              <div className="cs-panel__header">
                <div>
                  <h2>Publish Notification</h2>
                  <p>Broadcast operational announcements to CareSync portals.</p>
                </div>
              </div>
              <form className="cs-form" onSubmit={handleSendNotification}>
                <div className="cs-form-grid">
                  <div className="cs-field">
                    <label>Title *</label>
                    <input
                      className="cs-input"
                      value={noticeForm.title}
                      onChange={(e) =>
                        setNoticeForm((p) => ({ ...p, title: e.target.value }))
                      }
                      required
                    />
                  </div>
                  <div className="cs-field">
                    <label>Target Portal</label>
                    <select
                      className="cs-select"
                      value={noticeForm.targetRole}
                      onChange={(e) =>
                        setNoticeForm((p) => ({ ...p, targetRole: e.target.value }))
                      }
                    >
                      <option value="all">All Portals</option>
                      <option value="patient">Patients</option>
                      <option value="doctor">Doctors</option>
                      <option value="staff">Staff</option>
                      <option value="admin">Admins</option>
                    </select>
                  </div>
                  <div className="cs-field cs-field--full">
                    <label>Message *</label>
                    <textarea
                      rows={2}
                      className="cs-textarea"
                      value={noticeForm.message}
                      onChange={(e) =>
                        setNoticeForm((p) => ({ ...p, message: e.target.value }))
                      }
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
                    {saving ? "Publishing..." : "Publish Notification"}
                  </button>
                </div>
              </form>
            </section>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(patientModal)}
        onClose={() => {
          setPatientModal(null);
          setModalError("");
        }}
        title={
          patientModal?.mode === "edit"
            ? "Update Patient Record"
            : "Register New Patient"
        }
      >
        {patientModal && (
          <form className="cs-form" onSubmit={handleSavePatient}>
            {modalError && (
              <AlertBox
                tone="danger"
                message={modalError}
                onDismiss={() => setModalError("")}
              />
            )}
            <div className="cs-form-grid">
              <div className="cs-field">
                <label>Full Name *</label>
                <input
                  className="cs-input"
                  value={patientModal.fullName}
                  onChange={(e) =>
                    setPatientModal((p) => ({ ...p, fullName: e.target.value }))
                  }
                  required
                />
              </div>
              {patientModal.mode === "create" && (
                <>
                  <div className="cs-field">
                    <label>Email *</label>
                    <input
                      type="email"
                      className="cs-input"
                      value={patientModal.email}
                      onChange={(e) =>
                        setPatientModal((p) => ({ ...p, email: e.target.value }))
                      }
                      required
                    />
                  </div>
                  <div className="cs-field">
                    <label>Initial Password (min 8 chars) *</label>
                    <input
                      type="password"
                      minLength={8}
                      className="cs-input"
                      value={patientModal.password}
                      onChange={(e) =>
                        setPatientModal((p) => ({ ...p, password: e.target.value }))
                      }
                      required
                    />
                  </div>
                </>
              )}
              <div className="cs-field">
                <label>Phone</label>
                <input
                  className="cs-input"
                  value={patientModal.phone}
                  onChange={(e) =>
                    setPatientModal((p) => ({ ...p, phone: e.target.value }))
                  }
                />
              </div>
              <div className="cs-field">
                <label>Age</label>
                <input
                  type="number"
                  min="0"
                  className="cs-input"
                  value={patientModal.age}
                  onChange={(e) =>
                    setPatientModal((p) => ({ ...p, age: e.target.value }))
                  }
                />
              </div>
              <div className="cs-field">
                <label>Gender</label>
                <select
                  className="cs-select"
                  value={patientModal.gender}
                  onChange={(e) =>
                    setPatientModal((p) => ({ ...p, gender: e.target.value }))
                  }
                >
                  <option value="">Select</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div className="cs-field">
                <label>Blood Group</label>
                <input
                  className="cs-input"
                  value={patientModal.bloodGroup}
                  onChange={(e) =>
                    setPatientModal((p) => ({ ...p, bloodGroup: e.target.value }))
                  }
                />
              </div>
              <div className="cs-field cs-field--full">
                <label>Address</label>
                <input
                  className="cs-input"
                  value={patientModal.address}
                  onChange={(e) =>
                    setPatientModal((p) => ({ ...p, address: e.target.value }))
                  }
                />
              </div>
              <div className="cs-field cs-field--full">
                <label>Medical History</label>
                <textarea
                  rows={2}
                  className="cs-textarea"
                  value={patientModal.medicalHistory}
                  onChange={(e) =>
                    setPatientModal((p) => ({
                      ...p,
                      medicalHistory: e.target.value,
                    }))
                  }
                />
              </div>
            </div>
            <div className="cs-form-actions">
              <button
                type="button"
                className="cs-btn cs-btn--secondary"
                onClick={() => setPatientModal(null)}
              >
                Cancel
              </button>
              <button type="submit" className="cs-btn cs-btn--primary" disabled={saving}>
                {saving ? "Saving..." : "Save Patient"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={apptModal}
        onClose={() => {
          setApptModal(false);
          setModalError("");
        }}
        title="Schedule Appointment"
      >
        <form className="cs-form" onSubmit={handleBookAppointment}>
          {modalError && (
            <AlertBox
              tone="danger"
              message={modalError}
              onDismiss={() => setModalError("")}
            />
          )}
          <div className="cs-form-grid">
            <div className="cs-field">
              <label>Patient *</label>
              <select
                className="cs-select"
                value={apptForm.patientId}
                onChange={(e) =>
                  setApptForm((p) => ({ ...p, patientId: e.target.value }))
                }
                required
              >
                <option value="">Select patient</option>
                {patients.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.fullName} ({p.patientCode || "PAT"})
                  </option>
                ))}
              </select>
            </div>
            <div className="cs-field">
              <label>Doctor *</label>
              <select
                className="cs-select"
                value={apptForm.doctorId}
                onChange={(e) =>
                  setApptForm((p) => ({ ...p, doctorId: e.target.value }))
                }
                required
              >
                <option value="">Select doctor</option>
                {doctors.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name} · {d.specialization}
                  </option>
                ))}
              </select>
            </div>
            <div className="cs-field">
              <label>Date *</label>
              <input
                type="date"
                className="cs-input"
                min={new Date().toISOString().slice(0, 10)}
                value={apptForm.appointmentDate}
                onChange={(e) =>
                  setApptForm((p) => ({ ...p, appointmentDate: e.target.value }))
                }
                required
              />
            </div>
            <div className="cs-field">
              <label>Time *</label>
              <input
                type="time"
                className="cs-input"
                value={apptForm.appointmentTime}
                onChange={(e) =>
                  setApptForm((p) => ({ ...p, appointmentTime: e.target.value }))
                }
                required
              />
            </div>
            <div className="cs-field cs-field--full">
              <label>Reason</label>
              <input
                className="cs-input"
                value={apptForm.reason}
                onChange={(e) =>
                  setApptForm((p) => ({ ...p, reason: e.target.value }))
                }
                placeholder="Consultation summary"
              />
            </div>
          </div>
          <div className="cs-form-actions">
            <button
              type="button"
              className="cs-btn cs-btn--secondary"
              onClick={() => setApptModal(false)}
            >
              Cancel
            </button>
            <button type="submit" className="cs-btn cs-btn--primary" disabled={saving}>
              {saving ? "Scheduling..." : "Schedule Appointment"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={admitModal}
        onClose={() => {
          setAdmitModal(false);
          setModalError("");
        }}
        title="Admit Patient & Allocate Bed"
      >
        <form className="cs-form" onSubmit={handleAdmit}>
          {modalError && (
            <AlertBox
              tone="danger"
              message={modalError}
              onDismiss={() => setModalError("")}
            />
          )}
          <div className="cs-form-grid">
            <div className="cs-field">
              <label>Patient *</label>
              <select
                className="cs-select"
                value={admitForm.patientId}
                onChange={(e) =>
                  setAdmitForm((p) => ({ ...p, patientId: e.target.value }))
                }
                required
              >
                <option value="">Select patient</option>
                {patients.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.fullName} ({p.patientCode || "PAT"})
                  </option>
                ))}
              </select>
            </div>
            <div className="cs-field">
              <label>Attending Doctor *</label>
              <select
                className="cs-select"
                value={admitForm.attendingDoctorId}
                onChange={(e) =>
                  setAdmitForm((p) => ({
                    ...p,
                    attendingDoctorId: e.target.value,
                  }))
                }
                required
              >
                <option value="">Select doctor</option>
                {doctors.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name} ({d.specialization})
                  </option>
                ))}
              </select>
            </div>
            <div className="cs-field">
              <label>Available Bed *</label>
              <select
                className="cs-select"
                value={admitForm.bedId}
                onChange={(e) =>
                  setAdmitForm((p) => ({ ...p, bedId: e.target.value }))
                }
                required
              >
                <option value="">Select available bed</option>
                {availableBeds.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.bedNumber} · {b.type} ({b.ward || b.wardId?.name || "Ward"})
                  </option>
                ))}
              </select>
            </div>
            <div className="cs-field">
              <label>Priority</label>
              <select
                className="cs-select"
                value={admitForm.priority}
                onChange={(e) =>
                  setAdmitForm((p) => ({ ...p, priority: e.target.value }))
                }
              >
                <option value="Routine">Routine</option>
                <option value="Urgent">Urgent</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
            <div className="cs-field cs-field--full">
              <label>Admission Reason *</label>
              <input
                className="cs-input"
                value={admitForm.admissionReason}
                onChange={(e) =>
                  setAdmitForm((p) => ({ ...p, admissionReason: e.target.value }))
                }
                required
              />
            </div>
            <div className="cs-field cs-field--full">
              <label>Initial Diagnosis</label>
              <input
                className="cs-input"
                value={admitForm.diagnosis}
                onChange={(e) =>
                  setAdmitForm((p) => ({ ...p, diagnosis: e.target.value }))
                }
              />
            </div>
          </div>
          <div className="cs-form-actions">
            <button
              type="button"
              className="cs-btn cs-btn--secondary"
              onClick={() => setAdmitModal(false)}
            >
              Cancel
            </button>
            <button type="submit" className="cs-btn cs-btn--primary" disabled={saving}>
              {saving ? "Admitting..." : "Confirm Admission"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(transferModal)}
        onClose={() => {
          setTransferModal(null);
          setModalError("");
        }}
        title={`Transfer Bed · ${transferModal?.patientId?.fullName || ""}`}
        subtitle={`Current bed: ${transferModal?.bedNumber || ""}`}
      >
        <form className="cs-form" onSubmit={handleTransferBed}>
          {modalError && (
            <AlertBox
              tone="danger"
              message={modalError}
              onDismiss={() => setModalError("")}
            />
          )}
          <div className="cs-field">
            <label>Destination Available Bed *</label>
            <select
              className="cs-select"
              value={transferBedId}
              onChange={(e) => setTransferBedId(e.target.value)}
              required
            >
              <option value="">Select destination bed</option>
              {availableBeds.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.bedNumber} · {b.type} ({b.ward || b.wardId?.name || "Ward"})
                </option>
              ))}
            </select>
          </div>
          <div className="cs-field">
            <label>Transfer Note</label>
            <input
              className="cs-input"
              value={transferNote}
              onChange={(e) => setTransferNote(e.target.value)}
              placeholder="Reason for ward/bed transfer"
            />
          </div>
          <div className="cs-form-actions">
            <button
              type="button"
              className="cs-btn cs-btn--secondary"
              onClick={() => {
                setTransferModal(null);
                setModalError("");
              }}
            >
              Cancel
            </button>
            <button type="submit" className="cs-btn cs-btn--primary" disabled={saving}>
              {saving ? "Transferring..." : "Complete Bed Transfer"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(dischargeModal)}
        onClose={() => {
          if (!saving) {
            setDischargeModal(null);
            setModalError("");
          }
        }}
        eyebrow={dischargeModal?.admissionCode || "INPATIENT DISCHARGE"}
        title={`Discharge · ${dischargeModal?.patientId?.fullName || "Patient"}`}
        subtitle={`Bed ${dischargeModal?.bedNumber || ""} will be released back to Available status.`}
        size="sm"
      >
        <form className="cs-form" onSubmit={handleDischarge}>
          {modalError && (
            <AlertBox
              tone="danger"
              message={modalError}
              onDismiss={() => setModalError("")}
            />
          )}
          <div className="cs-field">
            <label htmlFor="ops-discharge-summary">Discharge Summary *</label>
            <textarea
              id="ops-discharge-summary"
              rows={3}
              className="cs-textarea"
              value={dischargeSummary}
              onChange={(e) => setDischargeSummary(e.target.value)}
              placeholder="Discharged in stable condition."
              required
            />
          </div>
          <div className="cs-modal__actions">
            <button
              type="button"
              className="cs-btn cs-btn--secondary"
              disabled={saving}
              onClick={() => {
                setDischargeModal(null);
                setModalError("");
              }}
            >
              Cancel
            </button>
            <button type="submit" className="cs-btn cs-btn--primary" disabled={saving}>
              {saving ? "Discharging..." : "Confirm Discharge"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(reviewModal)}
        onClose={() => {
          if (!saving) {
            setReviewModal(null);
            setModalError("");
          }
        }}
        eyebrow="PATIENT FEEDBACK REVIEW"
        title={`Review Feedback · ${reviewModal?.patientId?.fullName || "Patient"}`}
        subtitle={
          reviewModal?.department
            ? `Department: ${reviewModal.department} · Rating: ${reviewModal.rating}/5`
            : undefined
        }
        size="sm"
      >
        <form className="cs-form" onSubmit={handleReviewFeedback}>
          {modalError && (
            <AlertBox
              tone="danger"
              message={modalError}
              onDismiss={() => setModalError("")}
            />
          )}
          <div className="cs-field">
            <label htmlFor="ops-review-notes">Staff / Admin Review Note</label>
            <textarea
              id="ops-review-notes"
              rows={3}
              className="cs-textarea"
              value={reviewNotes}
              onChange={(e) => setReviewNotes(e.target.value)}
              placeholder="Enter review note or follow-up action..."
            />
          </div>
          <div className="cs-modal__actions">
            <button
              type="button"
              className="cs-btn cs-btn--secondary"
              disabled={saving}
              onClick={() => {
                setReviewModal(null);
                setModalError("");
              }}
            >
              Cancel
            </button>
            <button type="submit" className="cs-btn cs-btn--primary" disabled={saving}>
              {saving ? "Saving..." : "Mark Reviewed"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
