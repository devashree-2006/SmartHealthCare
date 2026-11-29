import { useEffect, useState } from "react";
import AppShell from "../../components/AppShell";
import PageHeader from "../../components/PageHeader";
import StatCard from "../../components/StatCard";
import AlertBox from "../../components/AlertBox";
import DataTable from "../../components/DataTable";
import HandoverSummaries from "./HandoverSummaries.jsx";
import DoctorAppointments from "./DoctorAppointments.jsx";
import DoctorPatientsView from "./DoctorPatientsView.jsx";
import BedAvailabilityReferralsView from "../../components/referrals/BedAvailabilityReferralsView.jsx";
import {
  ArrowRightIcon,
  BedIcon,
  CalendarIcon,
  CheckCircleIcon,
  ClipboardIcon,
  ClockIcon,
  DashboardIcon,
  HeartPulseIcon,
  PlusIcon,
  UserIcon,
  UsersIcon,
} from "../../components/Icons";
import { apiRequest } from "../../services/api";
import { useNotifications } from "../../services/useNotifications";

const buildDoctorState = (doc = {}) => ({
  name: doc.name || "Doctor",
  initials: getInitials(doc.name || "Doctor"),
  specialization: doc.specialization || "Specialist",
  doctorId: doc._id || doc.id || "",
  qualification: doc.qualification || "",
  email: doc.email || "",
  phone: doc.phone || "",
  hospital: doc.hospital || "",
  experience: doc.experience ?? 0,
});

const getInitials = (name = "Doctor") => {
  return (
    name
      .replace(/^Dr\.?\s*/i, "")
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0].toUpperCase())
      .join("") || "D"
  );
};

const getAppointmentColor = (index) => {
  const colors = ["blue", "purple", "green", "amber"];
  return colors[index % colors.length];
};

const formatAppointment = (item, index) => ({
  id: item._id,
  patientId: item.patientId || null,
  name: item.patientName,
  email: item.patientEmail || "",
  phone: item.patientPhone || "",
  initials: getInitials(item.patientName),
  type: item.type,
  time: item.appointmentTime,
  date: item.appointmentDate,
  status: item.status,
  color: getAppointmentColor(index),
  reason: item.reason || "",
});

const getStatusBadgeClass = (status) => {
  switch (status) {
    case "Confirmed":
      return "cs-badge--success";
    case "Waiting":
      return "cs-badge--warning";
    case "Completed":
      return "cs-badge--info";
    case "Rejected":
      return "cs-badge--danger";
    default:
      return "cs-badge--neutral";
  }
};

export default function DoctorDashboard({ user, onLogout }) {
  const [currentDate, setCurrentDate] = useState(new Date());
  const { notifications, markRead } = useNotifications(true);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentDate(new Date());
    }, 60000);

    return () => clearInterval(timer);
  }, []);

  const greeting =
    currentDate.getHours() < 12
      ? "Good morning"
      : currentDate.getHours() < 17
      ? "Good afternoon"
      : "Good evening";

  const [doctor, setDoctor] = useState(() => buildDoctorState(user || {}));
  const [doctorLoading, setDoctorLoading] = useState(true);
  const [doctorError, setDoctorError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  const [isEditing, setIsEditing] = useState(false);
  const [profileForm, setProfileForm] = useState({});
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState("");

  const [activePage, setActivePage] = useState("Dashboard");
  const [selectedAppointment, setSelectedAppointment] = useState(null);

  const [appointmentList, setAppointmentList] = useState([]);
  const [appointmentLoading, setAppointmentLoading] = useState(false);
  const [appointmentError, setAppointmentError] = useState("");
  const [updatingAppointmentId, setUpdatingAppointmentId] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const fetchDoctor = async () => {
      setDoctorLoading(true);
      setDoctorError("");

      try {
        const doctorData = await apiRequest("/doctors/profile");

        if (cancelled) return;

        setDoctor(buildDoctorState(doctorData));
      } catch (error) {
        console.error("Doctor fetch error:", error);

        if (!cancelled) {
          setDoctorError(error.message);
        }
      } finally {
        if (!cancelled) {
          setDoctorLoading(false);
        }
      }
    };

    fetchDoctor();

    return () => {
      cancelled = true;
    };
  }, [retryCount]);

  useEffect(() => {
    if (!/^[0-9a-fA-F]{24}$/.test(doctor.doctorId)) {
      return;
    }

    let cancelled = false;

    const fetchAppointments = async () => {
      setAppointmentLoading(true);
      setAppointmentError("");

      try {
        const data = await apiRequest("/appointments/doctor");

        if (!Array.isArray(data)) {
          throw new Error("Invalid appointment data received.");
        }

        if (!cancelled) {
          setAppointmentList(data.map(formatAppointment));
        }
      } catch (error) {
        console.error("Appointment fetch error:", error);

        if (!cancelled) {
          setAppointmentError(error.message);
        }
      } finally {
        if (!cancelled) {
          setAppointmentLoading(false);
        }
      }
    };

    fetchAppointments();

    return () => {
      cancelled = true;
    };
  }, [doctor.doctorId]);

  const menuItems = [
    { id: "Dashboard", label: "Dashboard", icon: DashboardIcon },
    {
      id: "Appointments",
      label: "Appointments",
      icon: CalendarIcon,
      badge: appointmentList.length,
    },
    { id: "Patient Details", label: "Patient Details", icon: UsersIcon },
    {
      id: "Handover Summaries",
      label: "Handover Summaries",
      icon: ClipboardIcon,
    },
    {
      id: "Bed Availability & Referrals",
      label: "Bed Availability & Referrals",
      icon: BedIcon,
    },
    { id: "My Profile", label: "My Profile", icon: UserIcon },
  ];

  const handleAppointmentStatusChange = async (id, newStatus) => {
    if (!id) {
      setAppointmentError("Invalid appointment ID.");
      return;
    }

    setUpdatingAppointmentId(id);
    setAppointmentError("");

    try {
      await apiRequest(`/appointments/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: newStatus }),
      });

      setAppointmentList((previousAppointments) =>
        previousAppointments.map((appointment) =>
          appointment.id === id
            ? { ...appointment, status: newStatus }
            : appointment
        )
      );

      setSelectedAppointment((previous) =>
        previous?.id === id ? { ...previous, status: newStatus } : previous
      );
    } catch (error) {
      console.error("Appointment update error:", error);
      setAppointmentError(error.message);
    } finally {
      setUpdatingAppointmentId(null);
    }
  };

  const handleEditProfile = () => {
    setProfileForm({
      name: doctor.name || "",
      email: doctor.email || "",
      phone: doctor.phone || "",
      specialization: doctor.specialization || "",
      qualification: doctor.qualification || "",
      experience: doctor.experience ?? 0,
      hospital: doctor.hospital || "",
    });

    setProfileMessage("");
    setIsEditing(true);
  };

  const handleProfileSave = async () => {
    if (!/^[0-9a-fA-F]{24}$/.test(doctor.doctorId)) {
      setProfileMessage(
        "A valid database doctor ID is required. Please refresh your profile."
      );
      return;
    }

    setSavingProfile(true);
    setProfileMessage("");

    try {
      const data = await apiRequest("/doctors/profile", {
        method: "PUT",
        body: JSON.stringify({
          ...profileForm,
          experience: Number(profileForm.experience),
        }),
      });

      const updatedDoctor = data.doctor;

      setDoctor({
        ...doctor,
        name: updatedDoctor.name,
        initials: getInitials(updatedDoctor.name),
        email: updatedDoctor.email,
        phone: updatedDoctor.phone,
        specialization: updatedDoctor.specialization,
        qualification: updatedDoctor.qualification,
        experience: updatedDoctor.experience,
        hospital: updatedDoctor.hospital,
      });

      setIsEditing(false);
      setProfileMessage("Profile updated successfully!");
    } catch (error) {
      setProfileMessage(error.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const uniquePatientCount = new Set(
    appointmentList
      .map((item) => item.patientId || item.name?.trim().toLowerCase())
      .filter(Boolean)
  ).size;

  const completedCount = appointmentList.filter(
    (item) => item.status === "Completed"
  ).length;
  const pendingCount = appointmentList.filter(
    (item) => item.status === "Waiting"
  ).length;
  const upcomingCount = appointmentList.filter(
    (item) => item.status === "Waiting" || item.status === "Confirmed"
  ).length;
  const completionPct = appointmentList.length
    ? Math.round((completedCount / appointmentList.length) * 100)
    : 0;

  const todayColumns = [
    {
      key: "name",
      label: "Patient",
      render: (appointment) => (
        <div className="cs-entity-cell">
          <span className={`cs-avatar cs-avatar--sm cs-avatar--${appointment.color}`}>
            {appointment.initials}
          </span>
          <strong>{appointment.name}</strong>
        </div>
      ),
    },
    { key: "type", label: "Visit type" },
    { key: "time", label: "Time" },
    {
      key: "status",
      label: "Status",
      render: (appointment) => (
        <span className={`cs-badge ${getStatusBadgeClass(appointment.status)}`}>
          {appointment.status === "Waiting" ? "Pending" : appointment.status}
        </span>
      ),
    },
    {
      key: "actions",
      label: "",
      render: (appointment) => (
        <button
          type="button"
          className="cs-btn cs-btn--secondary cs-btn--sm"
          onClick={() => setSelectedAppointment(appointment)}
          aria-label={`View ${appointment.name}`}
        >
          <ArrowRightIcon size={14} />
        </button>
      ),
    },
  ];

  return (
    <AppShell
      portalName="Doctor Portal"
      portalKey="doctor"
      menuLabel="CLINICAL WORKSPACE"
      navItems={menuItems}
      activeItem={activePage}
      onSelectItem={(pageId) => {
        setActivePage(pageId);
        setSelectedAppointment(null);
      }}
      currentSectionTitle={
        selectedAppointment ? `${activePage} / ${selectedAppointment.name}` : activePage
      }
      user={{
        name: doctor.name,
        subtitle: doctor.specialization,
        initials: doctor.initials,
      }}
      onLogout={onLogout}
      onProfileClick={() => {
        setActivePage("My Profile");
        setSelectedAppointment(null);
      }}
      helpTitle="Clinical support"
      helpText="Contact CareSync hospital IT or admin for assistance."
      notifications={notifications}
      onMarkNotificationRead={markRead}
    >
      {selectedAppointment ? (
        <section>
          <button
            type="button"
            className="cs-back-link"
            onClick={() => setSelectedAppointment(null)}
          >
            ← Back to {activePage}
          </button>

          <PageHeader
            eyebrow="APPOINTMENT INFORMATION"
            title={selectedAppointment.name}
            subtitle="Patient appointment and clinical consultation details"
            actions={
              <span
                className={`cs-badge ${getStatusBadgeClass(
                  selectedAppointment.status
                )}`}
              >
                {selectedAppointment.status === "Waiting"
                  ? "Pending"
                  : selectedAppointment.status}
              </span>
            }
          />

          <div className="cs-panel" style={{ maxWidth: 680 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                marginBottom: 18,
              }}
            >
              <div
                className={`cs-avatar cs-avatar--lg cs-avatar--${selectedAppointment.color}`}
              >
                {selectedAppointment.initials}
              </div>
              <div>
                <h2 style={{ fontSize: 20 }}>{selectedAppointment.name}</h2>
                <p style={{ color: "var(--cs-text-muted)", marginTop: 3 }}>
                  {selectedAppointment.type}
                </p>
              </div>
            </div>

            <div className="cs-detail-list">
              {selectedAppointment.email && (
                <div className="cs-detail-row">
                  <span>Patient email</span>
                  <strong>{selectedAppointment.email}</strong>
                </div>
              )}
              {selectedAppointment.phone && (
                <div className="cs-detail-row">
                  <span>Patient phone</span>
                  <strong>{selectedAppointment.phone}</strong>
                </div>
              )}
              <div className="cs-detail-row">
                <span>Appointment time</span>
                <strong>{selectedAppointment.time}</strong>
              </div>
              {selectedAppointment.date && (
                <div className="cs-detail-row">
                  <span>Appointment date</span>
                  <strong>
                    {new Date(selectedAppointment.date).toLocaleDateString(
                      "en-IN"
                    )}
                  </strong>
                </div>
              )}
              {selectedAppointment.reason && (
                <div className="cs-detail-row">
                  <span>Reason</span>
                  <strong>{selectedAppointment.reason}</strong>
                </div>
              )}
              <div className="cs-detail-row">
                <span>Appointment status</span>
                <strong>
                  {selectedAppointment.status === "Waiting"
                    ? "Pending"
                    : selectedAppointment.status}
                </strong>
              </div>
            </div>

            {selectedAppointment.status === "Waiting" && (
              <div className="cs-form-actions" style={{ marginTop: 20 }}>
                <button
                  type="button"
                  className="cs-btn cs-btn--primary"
                  disabled={updatingAppointmentId === selectedAppointment.id}
                  onClick={() =>
                    handleAppointmentStatusChange(
                      selectedAppointment.id,
                      "Confirmed"
                    )
                  }
                >
                  {updatingAppointmentId === selectedAppointment.id
                    ? "Updating..."
                    : "Accept Appointment"}
                </button>

                <button
                  type="button"
                  className="cs-btn cs-btn--danger"
                  disabled={updatingAppointmentId === selectedAppointment.id}
                  onClick={() =>
                    handleAppointmentStatusChange(
                      selectedAppointment.id,
                      "Rejected"
                    )
                  }
                >
                  Reject Appointment
                </button>
              </div>
            )}

            {selectedAppointment.status === "Confirmed" && (
              <div className="cs-form-actions" style={{ marginTop: 20 }}>
                <button
                  type="button"
                  className="cs-btn cs-btn--primary"
                  disabled={updatingAppointmentId === selectedAppointment.id}
                  onClick={() =>
                    handleAppointmentStatusChange(
                      selectedAppointment.id,
                      "Completed"
                    )
                  }
                >
                  {updatingAppointmentId === selectedAppointment.id
                    ? "Updating..."
                    : "Mark as Completed"}
                </button>
              </div>
            )}

            {appointmentError && (
              <div style={{ marginTop: 14 }}>
                <AlertBox tone="danger" message={appointmentError} />
              </div>
            )}

            <p className="cs-demo-note">
              Appointment information is retrieved from the database.
            </p>
          </div>
        </section>
      ) : activePage === "Handover Summaries" ? (
        <HandoverSummaries doctorId={doctor.doctorId} />
      ) : activePage === "Patient Details" ? (
        <DoctorPatientsView doctor={doctor} />
      ) : activePage === "Bed Availability & Referrals" ? (
        <BedAvailabilityReferralsView role="doctor" />
      ) : activePage === "Appointments" ? (
        <>
          {appointmentError && (
            <AlertBox tone="danger" message={appointmentError} />
          )}
          <DoctorAppointments
            appointments={appointmentList}
            onSelect={setSelectedAppointment}
            onStatusChange={handleAppointmentStatusChange}
            loading={appointmentLoading}
            error={appointmentError}
          />
        </>
      ) : (
        <>
          <PageHeader
            eyebrow={
              activePage === "My Profile"
                ? "DOCTOR WORKSPACE · PROFILE"
                : "DOCTOR WORKSPACE · OVERVIEW"
            }
            title={
              activePage === "Dashboard"
                ? `${greeting}, ${doctor.name}`
                : activePage
            }
            subtitle={
              activePage === "Dashboard"
                ? "Here's your clinical healthcare overview for today."
                : activePage === "My Profile"
                ? "View and manage your professional credentials."
                : `Manage your ${activePage.toLowerCase()} in one place.`
            }
            actions={
              activePage !== "My Profile" && (
                <button
                  type="button"
                  className="cs-btn cs-btn--primary"
                  onClick={() => {
                    setActivePage("Appointments");
                  }}
                >
                  <PlusIcon size={16} />
                  <span>View Appointments</span>
                </button>
              )
            }
          />

          {activePage === "Dashboard" && (
            <>
              <section className="cs-hero-banner">
                <div className="cs-hero-banner__copy">
                  <span className="cs-hero-banner__tag">
                    YOUR DAILY OVERVIEW
                  </span>
                  <h2>Better care starts with you.</h2>
                  <p>
                    Stay organized, review your consultations, and keep your
                    patients&apos; care on track across CareSync.
                  </p>
                  <button
                    type="button"
                    className="cs-hero-banner__cta"
                    onClick={() => setActivePage("Appointments")}
                  >
                    <span>View today&apos;s schedule</span>
                    <ArrowRightIcon size={15} />
                  </button>
                </div>

                <div className="cs-hero-banner__art" aria-hidden="true">
                  <HeartPulseIcon size={40} />
                </div>
              </section>

              <section className="cs-stats-grid">
                <StatCard
                  title="Patients in Records"
                  value={uniquePatientCount.toString()}
                  caption="Based on appointment records"
                  icon={<UsersIcon size={19} />}
                  tone="teal"
                />
                <StatCard
                  title="Total Appointments"
                  value={appointmentList.length.toString()}
                  caption="All scheduled visits"
                  icon={<CalendarIcon size={19} />}
                  tone="blue"
                />
                <StatCard
                  title="Completed Visits"
                  value={completedCount.toString().padStart(2, "0")}
                  caption="Completed appointments"
                  icon={<CheckCircleIcon size={19} />}
                  tone="green"
                />
                <StatCard
                  title="Pending Requests"
                  value={pendingCount.toString().padStart(2, "0")}
                  caption="Needs attention"
                  icon={<ClockIcon size={19} />}
                  tone="amber"
                />
              </section>

              <section className="cs-grid-split">
                <div className="cs-panel" style={{ marginBottom: 0 }}>
                  <div className="cs-panel__header">
                    <div>
                      <h2>Today&apos;s Appointments</h2>
                      <p>Your upcoming patient consultations</p>
                    </div>

                    <button
                      type="button"
                      className="cs-btn cs-btn--ghost"
                      onClick={() => setActivePage("Appointments")}
                    >
                      <span>View all</span>
                      <ArrowRightIcon size={14} />
                    </button>
                  </div>

                  <DataTable
                    columns={todayColumns}
                    rows={appointmentList.slice(0, 4)}
                    loading={appointmentLoading}
                    loadingText="Loading appointments..."
                    emptyTitle="No matching appointments found"
                    emptyMessage="Your upcoming consultations will appear here."
                  />
                </div>

                <div className="cs-panel" style={{ marginBottom: 0 }}>
                  <div className="cs-panel__header">
                    <div>
                      <h2>Daily Schedule</h2>
                      <p>Consultation timeline</p>
                    </div>
                  </div>

                  <div className="cs-form-grid" style={{ marginBottom: 16 }}>
                    <div className="cs-metric-tile">
                      <span>Total visits</span>
                      <strong>{appointmentList.length}</strong>
                    </div>
                    <div className="cs-metric-tile">
                      <span>Upcoming</span>
                      <strong>{upcomingCount}</strong>
                    </div>
                  </div>

                  <div style={{ marginBottom: 16 }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: 12,
                        marginBottom: 8,
                        color: "var(--cs-text-secondary)",
                      }}
                    >
                      <span>Completion rate</span>
                      <strong>{completionPct}%</strong>
                    </div>
                    <div className="cs-progress-track">
                      <div
                        className="cs-progress-fill"
                        style={{ width: `${completionPct}%` }}
                      />
                    </div>
                    <p
                      style={{
                        marginTop: 8,
                        fontSize: 12,
                        color: "var(--cs-text-muted)",
                      }}
                    >
                      {completedCount} of {appointmentList.length} appointments
                      completed
                    </p>
                  </div>

                  <AlertBox
                    tone="info"
                    title="Care tip"
                    message="Review patient history and handover notes before each consultation."
                  />
                </div>
              </section>
            </>
          )}

          {activePage === "My Profile" && (
            <section className="cs-panel" style={{ maxWidth: 740 }}>
              <div className="cs-panel__header">
                <div>
                  <h2>Doctor Profile</h2>
                  <p>Your professional details from MongoDB</p>
                </div>

                {!isEditing && (
                  <button
                    type="button"
                    className="cs-btn cs-btn--primary cs-btn--sm"
                    onClick={handleEditProfile}
                    disabled={doctorLoading}
                  >
                    Edit Profile
                  </button>
                )}
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 16,
                  marginBottom: 20,
                  paddingBottom: 18,
                  borderBottom: "1px solid var(--cs-border)",
                }}
              >
                <div className="cs-avatar cs-avatar--lg">
                  {isEditing
                    ? getInitials(profileForm.name || "Doctor")
                    : doctor.initials}
                </div>
                <div>
                  <h2 style={{ fontSize: 20 }}>{doctor.name}</h2>
                  <p style={{ color: "var(--cs-text-muted)", marginTop: 3 }}>
                    {doctor.specialization}
                  </p>
                </div>
              </div>

              {isEditing ? (
                <div className="cs-form">
                  <div className="cs-form-grid">
                    {[
                      ["name", "Full Name", "text"],
                      ["email", "Email Address", "email"],
                      ["phone", "Phone Number", "text"],
                      ["specialization", "Specialization", "text"],
                      ["qualification", "Qualification", "text"],
                      ["experience", "Experience (Years)", "number"],
                      ["hospital", "Hospital", "text"],
                    ].map(([field, label, type]) => (
                      <div className="cs-field" key={field}>
                        <label>{label}</label>
                        <input
                          className="cs-input"
                          type={type}
                          min={type === "number" ? "0" : undefined}
                          value={profileForm[field] ?? ""}
                          onChange={(event) =>
                            setProfileForm({
                              ...profileForm,
                              [field]: event.target.value,
                            })
                          }
                        />
                      </div>
                    ))}
                  </div>

                  <div className="cs-form-actions">
                    <button
                      type="button"
                      className="cs-btn cs-btn--primary"
                      onClick={handleProfileSave}
                      disabled={savingProfile}
                    >
                      {savingProfile ? "Saving..." : "Save Changes"}
                    </button>

                    <button
                      type="button"
                      className="cs-btn cs-btn--secondary"
                      onClick={() => {
                        setIsEditing(false);
                        setProfileMessage("");
                      }}
                      disabled={savingProfile}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="cs-detail-list">
                  {[
                    ["Doctor ID", doctor.doctorId],
                    ["Qualification", doctor.qualification],
                    ["Experience", `${doctor.experience} years`],
                    ["Email address", doctor.email],
                    ["Phone number", doctor.phone],
                    ["Hospital", doctor.hospital],
                  ].map(([label, value]) => (
                    <div className="cs-detail-row" key={label}>
                      <span>{label}</span>
                      <strong>{value || "Not provided"}</strong>
                    </div>
                  ))}
                </div>
              )}

              {profileMessage && (
                <div style={{ marginTop: 16 }}>
                  <AlertBox
                    tone={
                      profileMessage.includes("successfully") ? "success" : "danger"
                    }
                    message={profileMessage}
                  />
                </div>
              )}

              {doctorError && (
                <div style={{ marginTop: 16 }}>
                  <AlertBox
                    tone="danger"
                    title="Unable to load live doctor profile"
                    message={doctorError}
                    actionLabel="Retry"
                    onAction={() => setRetryCount((count) => count + 1)}
                  />
                </div>
              )}

              {!doctorError && !profileMessage && !isEditing && (
                <p className="cs-demo-note">
                  Doctor profile information is loaded live from CareSync.
                </p>
              )}
            </section>
          )}
        </>
      )}
    </AppShell>
  );
}
