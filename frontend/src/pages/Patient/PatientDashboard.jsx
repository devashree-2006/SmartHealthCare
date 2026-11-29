import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageHeader from "../../components/PageHeader";
import StatCard from "../../components/StatCard";
import AlertBox from "../../components/AlertBox";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  BedIcon,
  CalendarIcon,
  FileTextIcon,
  HeartPulseIcon,
  NavigationIcon,
  RefreshIcon,
} from "../../components/Icons";
import { apiRequest } from "../../services/api";
import {
  getAdmissions,
  getMyMedicalRecords,
  getMyPrescriptions,
} from "../../services/careSyncApi";
import { getReferrals } from "../../services/hospitalReferralApi";

const statusBadgeClass = (status) => {
  switch (status) {
    case "Confirmed":
    case "Completed":
    case "Active":
      return "cs-badge--success";
    case "Waiting":
    case "Pending":
      return "cs-badge--warning";
    case "Rejected":
    case "Cancelled":
      return "cs-badge--danger";
    default:
      return "cs-badge--info";
  }
};

export default function PatientDashboard({ user }) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [appointments, setAppointments] = useState([]);
  const [records, setRecords] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [referrals, setReferrals] = useState([]);
  const [admissions, setAdmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [apptsData, recsData, rxData, refsData, admData] = await Promise.all([
        apiRequest("/appointments/mine"),
        getMyMedicalRecords(),
        getMyPrescriptions(),
        getReferrals(),
        getAdmissions(),
      ]);

      setAppointments(Array.isArray(apptsData) ? apptsData : []);
      setRecords(Array.isArray(recsData) ? recsData : []);
      setPrescriptions(Array.isArray(rxData) ? rxData : []);
      setReferrals(Array.isArray(refsData) ? refsData : []);
      setAdmissions(Array.isArray(admData) ? admData : []);
    } catch (err) {
      setError(err.message || "Unable to load your patient overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      apiRequest("/appointments/mine"),
      getMyMedicalRecords(),
      getMyPrescriptions(),
      getReferrals(),
      getAdmissions(),
    ])
      .then(([apptsData, recsData, rxData, refsData, admData]) => {
        if (cancelled) return;
        setAppointments(Array.isArray(apptsData) ? apptsData : []);
        setRecords(Array.isArray(recsData) ? recsData : []);
        setPrescriptions(Array.isArray(rxData) ? rxData : []);
        setReferrals(Array.isArray(refsData) ? refsData : []);
        setAdmissions(Array.isArray(admData) ? admData : []);
        setError("");
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || "Unable to load your patient overview.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const upcomingAppointments = appointments.filter((item) =>
    ["Waiting", "Confirmed"].includes(item.status)
  );
  const nextAppointment = upcomingAppointments[0] || appointments[0];
  const activePrescriptions = prescriptions.filter((item) => item.status === "Active");
  const activeAdmission = admissions.find((item) => item.status === "Admitted");
  const firstName = user?.fullName?.trim()?.split(/\s+/)[0] || "Patient";

  return (
    <div className="cs-stack">
      <PageHeader
        eyebrow="PATIENT PORTAL · OVERVIEW"
        title={`Welcome back, ${firstName}!`}
        subtitle={t("patientOverviewSub", {
          defaultValue:
            "Monitor your live CareSync appointments, medical records, prescriptions, and care navigation.",
        })}
        actions={
          <div className="cs-form-actions">
            <button
              type="button"
              className="cs-btn cs-btn--secondary"
              onClick={loadDashboard}
              disabled={loading}
            >
              <RefreshIcon size={16} />
              <span>{loading ? "Refreshing..." : "Refresh"}</span>
            </button>
            <button
              type="button"
              className="cs-btn cs-btn--primary"
              onClick={() => navigate("/appointments")}
            >
              <CalendarIcon size={16} />
              <span>{t("bookAppointment", { defaultValue: "Book Appointment" })}</span>
            </button>
          </div>
        }
      />

      {error && (
        <AlertBox
          tone="danger"
          title="Unable to load dashboard"
          message={error}
          actionLabel="Retry"
          onAction={loadDashboard}
        />
      )}

      {activeAdmission && (
        <AlertBox
          tone="info"
          title={`Active Inpatient Admission · ${activeAdmission.admissionCode}`}
          message={`Allocated to Bed ${activeAdmission.bedNumber}${
            activeAdmission.wardId?.name ? ` (${activeAdmission.wardId.name})` : ""
          } under ${activeAdmission.attendingDoctorId?.name || "Attending Physician"}.`}
        />
      )}

      <div className="cs-stats-grid">
        <StatCard
          title="Upcoming Appointments"
          value={loading ? "…" : upcomingAppointments.length}
          caption={
            nextAppointment
              ? `Next: ${nextAppointment.appointmentDate} · ${nextAppointment.appointmentTime}`
              : "No active appointments scheduled"
          }
          tone="teal"
          icon={<CalendarIcon size={18} />}
        />
        <StatCard
          title="Medical Records"
          value={loading ? "…" : records.length}
          caption="Verified clinician documents"
          tone="blue"
          icon={<FileTextIcon size={18} />}
        />
        <StatCard
          title="Active Prescriptions"
          value={loading ? "…" : activePrescriptions.length}
          caption={`${prescriptions.length} total prescriptions`}
          tone="green"
          icon={<HeartPulseIcon size={18} />}
        />
        <StatCard
          title={activeAdmission ? "Allocated Bed" : "Hospital Referrals"}
          value={loading ? "…" : activeAdmission ? activeAdmission.bedNumber : referrals.length}
          caption={
            activeAdmission
              ? activeAdmission.wardId?.name || "Inpatient Care"
              : `${referrals.filter((r) => r.status === "Pending").length} pending referrals`
          }
          tone="amber"
          icon={<BedIcon size={18} />}
        />
      </div>

      <div className="cs-grid-2">
        <section className="cs-panel">
          <div className="cs-panel__header">
            <div>
              <h2>Recent Appointments</h2>
              <p>Live status updates directly from your doctors.</p>
            </div>
            <button
              type="button"
              className="cs-btn cs-btn--ghost cs-btn--sm"
              onClick={() => navigate("/appointments")}
            >
              <span>Manage</span>
              <ArrowRightIcon size={14} />
            </button>
          </div>

          {loading ? (
            <p className="cs-muted">Loading appointments...</p>
          ) : appointments.length === 0 ? (
            <div className="cs-empty-state">
              <strong>No appointments yet</strong>
              <p>Book a consultation with a CareSync specialist to get started.</p>
              <button
                type="button"
                className="cs-btn cs-btn--primary cs-btn--sm"
                onClick={() => navigate("/appointments")}
              >
                Book Now
              </button>
            </div>
          ) : (
            <div className="cs-stack">
              {appointments.slice(0, 4).map((appt) => (
                <article key={appt._id} className="cs-list-card">
                  <div className="cs-list-card__top">
                    <div>
                      <strong>{appt.doctorName || appt.doctorId?.name || "Doctor"}</strong>
                      <p className="cs-muted">
                        {appt.specialization || appt.type} · {appt.appointmentDate} at{" "}
                        {appt.appointmentTime}
                      </p>
                    </div>
                    <span className={`cs-badge ${statusBadgeClass(appt.status)}`}>
                      {appt.status === "Waiting" ? "Pending" : appt.status}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="cs-panel">
          <div className="cs-panel__header">
            <div>
              <h2>Latest Clinical Documents</h2>
              <p>Medical records and active medication orders.</p>
            </div>
            <button
              type="button"
              className="cs-btn cs-btn--ghost cs-btn--sm"
              onClick={() => navigate("/records")}
            >
              <span>Open Records</span>
              <ArrowRightIcon size={14} />
            </button>
          </div>

          {loading ? (
            <p className="cs-muted">Loading records...</p>
          ) : records.length === 0 && prescriptions.length === 0 ? (
            <div className="cs-empty-state">
              <strong>No medical records published yet</strong>
              <p>Consultation notes, lab results, and prescriptions will appear here.</p>
            </div>
          ) : (
            <div className="cs-stack">
              {records.slice(0, 3).map((rec) => (
                <article key={rec._id} className="cs-list-card">
                  <div className="cs-list-card__top">
                    <div>
                      <strong>{rec.title}</strong>
                      <p className="cs-muted">
                        {rec.recordType} · {rec.doctorId?.name || "Clinician"} ·{" "}
                        {new Date(rec.recordedAt || rec.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <span className="cs-badge cs-badge--info">{rec.recordCode}</span>
                  </div>
                </article>
              ))}
              {prescriptions.slice(0, 2).map((rx) => (
                <article key={rx._id} className="cs-list-card">
                  <div className="cs-list-card__top">
                    <div>
                      <strong>Rx: {rx.diagnosis}</strong>
                      <p className="cs-muted">
                        {rx.medications?.length || 0} medication(s) ·{" "}
                        {rx.doctorId?.name || "Doctor"}
                      </p>
                    </div>
                    <span className={`cs-badge ${statusBadgeClass(rx.status)}`}>
                      {rx.status}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="cs-panel">
        <div className="cs-panel__header">
          <div>
            <h2>Quick Services</h2>
            <p>Access hospital navigation, partner referrals, feedback, and urgent support.</p>
          </div>
        </div>
        <div className="cs-metric-tiles">
          <button
            type="button"
            className="cs-list-card"
            style={{ textAlign: "left", cursor: "pointer" }}
            onClick={() => navigate("/navigation")}
          >
            <div className="cs-list-card__top">
              <strong>Indoor Navigation</strong>
              <NavigationIcon size={18} />
            </div>
            <p className="cs-muted">Locate departments, rooms, and accessible routes.</p>
          </button>

          <button
            type="button"
            className="cs-list-card"
            style={{ textAlign: "left", cursor: "pointer" }}
            onClick={() => navigate("/referrals")}
          >
            <div className="cs-list-card__top">
              <strong>Bed Availability & Referrals</strong>
              <BedIcon size={18} />
            </div>
            <p className="cs-muted">Check hospital capacity and track referral transfers.</p>
          </button>

          <button
            type="button"
            className="cs-list-card"
            style={{ textAlign: "left", cursor: "pointer" }}
            onClick={() => navigate("/emergency")}
          >
            <div className="cs-list-card__top">
              <strong>Emergency Support</strong>
              <AlertTriangleIcon size={18} />
            </div>
            <p className="cs-muted">Send an urgent clinical alert or call emergency care.</p>
          </button>
        </div>
      </section>
    </div>
  );
}
