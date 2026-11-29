import { useState, useEffect } from "react";
import AppShell from "../../components/AppShell";
import PageHeader from "../../components/PageHeader";
import StatCard from "../../components/StatCard";
import AlertBox from "../../components/AlertBox";
import {
  ArrowRightIcon,
  BedIcon,
  BuildingIcon,
  CheckCircleIcon,
  ClipboardIcon,
  ClockIcon,
  DashboardIcon,
  HeartPulseIcon,
  TransferIcon,
  UserIcon,
} from "../../components/Icons";
import { apiRequest } from "../../services/api";
import HandoverTasks from "./HandoverTasks";
import PatientTransfers from "./PatientTransfers";
import Attendance from "./Attendance";
import StaffTasks from "./StaffTasks";
import ClinicalOperationsView from "../Shared/ClinicalOperationsView";
import BedAvailabilityReferralsView from "../../components/referrals/BedAvailabilityReferralsView";
import { useNotifications } from "../../services/useNotifications";

const SHIFT_HOURS = {
  Morning: "8:00 AM – 4:00 PM",
  Evening: "4:00 PM – 12:00 AM",
  Night: "12:00 AM – 8:00 AM",
};

function StaffDashboard({ onLogout, user }) {
  const [tasks, setTasks] = useState([]);
  const [attendance, setAttendance] = useState(null);
  const [activePage, setActivePage] = useState("Dashboard");
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState("");
  const { notifications, markRead } = useNotifications(true);

  const today = new Date().toLocaleDateString("en-IN");

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [taskData, attendanceData] = await Promise.all([
          apiRequest("/staff-tasks"),
          apiRequest("/staff-attendance"),
        ]);

        if (cancelled) return;

        setTasks(
          taskData.map((task) => ({
            ...task,
            done: task.status === "Completed",
          }))
        );

        const todayRecord = attendanceData.find(
          (record) => record.date === today
        );

        setAttendance(todayRecord || null);
      } catch (error) {
        console.error("Dashboard loading error:", error.message);
      } finally {
        if (!cancelled) {
          setDashboardLoading(false);
        }
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [today]);

  const completed = tasks.filter((t) => t.done).length;
  const percentage = tasks.length
    ? Math.round((completed / tasks.length) * 100)
    : 0;
  const pending = tasks.length - completed;

  const navigation = [
    { id: "Dashboard", label: "Dashboard", icon: DashboardIcon },
    {
      id: "My Tasks",
      label: "My Tasks",
      icon: CheckCircleIcon,
      badge: pending > 0 ? pending : undefined,
    },
    { id: "Handover Tasks", label: "Handover Tasks", icon: ClipboardIcon },
    { id: "Patient Transfers", label: "Patient Transfers", icon: TransferIcon },
    {
      id: "Clinical Operations",
      label: "Patients, Admissions & Alerts",
      icon: HeartPulseIcon,
    },
    {
      id: "Bed Availability & Referrals",
      label: "Bed Availability & Referrals",
      icon: BedIcon,
    },
    { id: "Attendance", label: "Attendance", icon: ClockIcon },
    { id: "My Profile", label: "My Profile", icon: UserIcon },
  ];

  const toggleTask = async (id, currentStatus) => {
    try {
      setDashboardError("");
      const newStatus = currentStatus ? "Pending" : "Completed";

      const updated = await apiRequest(`/staff-tasks/${id}`, {
        method: "PUT",
        body: JSON.stringify({ status: newStatus }),
      });

      setTasks((prev) =>
        prev.map((task) =>
          task._id === id
            ? { ...task, ...updated, done: updated.status === "Completed" }
            : task
        )
      );
    } catch (error) {
      console.error("Task update failed:", error.message);
      setDashboardError(error.message || "Unable to update task. Please try again.");
    }
  };

  const circumference = 2 * Math.PI * 48;

  const attendanceStatus = attendance?.checkOut
    ? "Checked Out"
    : attendance?.checkIn
    ? "Checked In"
    : "Not Checked In";

  const staffName = user?.name || user?.staffId || "Hospital Staff";
  const staffInitials =
    staffName
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join("") || "S";

  const staffRoleLabel = user?.staffRole || "Staff Member";
  const shiftLabel = user?.shift || "Morning";
  const shiftHours = SHIFT_HOURS[shiftLabel] || "Assigned Shift Schedule";

  return (
    <AppShell
      portalName="Staff Portal"
      portalKey="staff"
      menuLabel="STAFF WORKSPACE"
      navItems={navigation}
      activeItem={activePage}
      onSelectItem={setActivePage}
      user={{
        name: staffName,
        subtitle: staffRoleLabel,
        initials: staffInitials,
      }}
      onLogout={onLogout}
      onProfileClick={() => setActivePage("My Profile")}
      helpTitle="Need assistance?"
      helpText="Contact your CareSync hospital administrator for support."
      notifications={notifications}
      onMarkNotificationRead={markRead}
    >
      {activePage === "Dashboard" && (
        <>
          <PageHeader
            eyebrow="STAFF WORKSPACE · OVERVIEW"
            title="Staff Dashboard"
            subtitle="Welcome back! Here's your hospital operations workspace."
            actions={
              <button
                type="button"
                className="cs-btn cs-btn--primary"
                onClick={() => setActivePage("My Tasks")}
              >
                <span>View My Tasks</span>
                <ArrowRightIcon size={15} />
              </button>
            }
          />

          {dashboardError && (
            <AlertBox
              tone="danger"
              message={dashboardError}
              onDismiss={() => setDashboardError("")}
            />
          )}

          {dashboardLoading ? (
            <div className="cs-panel">Loading dashboard data...</div>
          ) : (
            <>
              <section className="cs-hero-banner">
                <div className="cs-hero-banner__copy">
                  <span className="cs-hero-banner__tag">SHIFT OPERATIONS</span>
                  <h2>Keep ward workflows running smoothly.</h2>
                  <p>
                    Monitor assigned tasks, manage shift handovers, coordinate
                    patient transfers, and track attendance in one place.
                  </p>
                  <button
                    type="button"
                    className="cs-hero-banner__cta"
                    onClick={() => setActivePage("Attendance")}
                  >
                    <span>Attendance: {attendanceStatus}</span>
                    <ArrowRightIcon size={15} />
                  </button>
                </div>
                <div className="cs-hero-banner__art" aria-hidden="true">
                  <HeartPulseIcon size={38} />
                </div>
              </section>

              <section className="cs-stats-grid">
                <StatCard
                  title="Total Tasks"
                  value={tasks.length}
                  caption="Assigned tasks"
                  icon={<ClipboardIcon size={19} />}
                  tone="teal"
                />
                <StatCard
                  title="Completed"
                  value={completed}
                  caption="Tasks finished"
                  icon={<CheckCircleIcon size={19} />}
                  tone="green"
                />
                <StatCard
                  title="Pending"
                  value={pending}
                  caption="Tasks remaining"
                  icon={<ClockIcon size={19} />}
                  tone="amber"
                />
                <StatCard
                  title="Department"
                  value={user?.department || "General Ward"}
                  caption="Assigned department"
                  icon={<BuildingIcon size={19} />}
                  tone="blue"
                />
              </section>

              <section className="cs-grid-split">
                <div className="cs-panel" style={{ marginBottom: 0 }}>
                  <div className="cs-panel__header">
                    <div>
                      <h2>My Task Completion</h2>
                      <p>Progress across your assigned duties</p>
                    </div>
                  </div>

                  <div className="cs-progress-ring-wrap">
                    <svg className="cs-progress-ring" viewBox="0 0 120 120">
                      <circle
                        cx="60"
                        cy="60"
                        r="48"
                        fill="none"
                        stroke="#e2e9ee"
                        strokeWidth="10"
                      />
                      <circle
                        cx="60"
                        cy="60"
                        r="48"
                        fill="none"
                        stroke="#0f766e"
                        strokeWidth="10"
                        strokeLinecap="round"
                        strokeDasharray={circumference}
                        strokeDashoffset={
                          circumference * (1 - percentage / 100)
                        }
                        transform="rotate(-90 60 60)"
                        style={{ transition: "stroke-dashoffset 0.4s ease" }}
                      />
                      <text x="60" y="68" textAnchor="middle">
                        {percentage}%
                      </text>
                    </svg>

                    <div>
                      <h3 style={{ fontSize: 20, marginBottom: 6 }}>
                        {percentage}% Completed
                      </h3>
                      <p style={{ color: "var(--cs-text-secondary)", fontSize: 13 }}>
                        You have finished {completed} of {tasks.length} assigned
                        tasks.
                      </p>
                      <p
                        style={{
                          marginTop: 8,
                          color: "var(--cs-primary)",
                          fontWeight: 700,
                          fontSize: 13,
                        }}
                      >
                        {pending === 0
                          ? "All tasks completed!"
                          : "Keep up the good work!"}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="cs-panel" style={{ marginBottom: 0 }}>
                  <div className="cs-panel__header">
                    <div>
                      <h2>Attendance Overview</h2>
                      <p>Today&apos;s shift check-in summary</p>
                    </div>
                  </div>

                  <div className="cs-detail-list">
                    <div className="cs-detail-row">
                      <span>Today&apos;s Status</span>
                      <span
                        className={`cs-badge ${
                          attendance?.checkOut || attendance?.checkIn
                            ? "cs-badge--success"
                            : "cs-badge--warning"
                        }`}
                      >
                        {attendanceStatus}
                      </span>
                    </div>
                    <div className="cs-detail-row">
                      <span>Shift</span>
                      <strong>{user?.shift || "Morning"}</strong>
                    </div>
                    <div className="cs-detail-row">
                      <span>Check In</span>
                      <strong>{attendance?.checkIn || "Not recorded"}</strong>
                    </div>
                    <div className="cs-detail-row">
                      <span>Check Out</span>
                      <strong>{attendance?.checkOut || "Not recorded"}</strong>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="cs-btn cs-btn--primary cs-btn--full"
                    style={{ marginTop: 16 }}
                    onClick={() => setActivePage("Attendance")}
                  >
                    View Attendance
                  </button>
                </div>
              </section>

              <section className="cs-grid-split" style={{ marginBottom: 0 }}>
                <div className="cs-panel" style={{ marginBottom: 0 }}>
                  <div className="cs-panel__header">
                    <div>
                      <h2>Today&apos;s Assigned Tasks</h2>
                      <p>Toggle completion status directly</p>
                    </div>
                    <button
                      type="button"
                      className="cs-btn cs-btn--ghost"
                      onClick={() => setActivePage("My Tasks")}
                    >
                      View all →
                    </button>
                  </div>

                  {tasks.length === 0 ? (
                    <div className="cs-empty-state">
                      <p>No tasks assigned.</p>
                    </div>
                  ) : (
                    <div className="cs-stack">
                      {tasks.map((task) => (
                        <div className="cs-list-card" key={task._id}>
                          <input
                            type="checkbox"
                            checked={task.done}
                            onChange={() => toggleTask(task._id, task.done)}
                            aria-label={`Mark ${task.title} as ${
                              task.done ? "pending" : "completed"
                            }`}
                            style={{
                              accentColor: "var(--cs-primary)",
                              width: 18,
                              height: 18,
                              cursor: "pointer",
                            }}
                          />
                          <div className="cs-list-card__body">
                            <h3
                              style={{
                                textDecoration: task.done
                                  ? "line-through"
                                  : "none",
                                color: task.done
                                  ? "var(--cs-text-muted)"
                                  : "var(--cs-text)",
                              }}
                            >
                              {task.title}
                            </h3>
                            <span className="cs-list-card__meta">
                              {task.due || "No time specified"}
                            </span>
                          </div>
                          <span
                            className={`cs-badge ${
                              task.priority === "High"
                                ? "cs-badge--danger"
                                : "cs-badge--warning"
                            }`}
                          >
                            {task.priority}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="cs-stack">
                  <div className="cs-panel" style={{ marginBottom: 0 }}>
                    <div className="cs-panel__header">
                      <div>
                        <h2>My Shift Information</h2>
                        <p>Current roster assignment</p>
                      </div>
                    </div>
                    <div className="cs-detail-list">
                      <div className="cs-detail-row">
                        <span>Shift</span>
                        <strong>{shiftLabel}</strong>
                      </div>
                      <div className="cs-detail-row">
                        <span>Working Hours</span>
                        <strong>{shiftHours}</strong>
                      </div>
                      <div className="cs-detail-row">
                        <span>Department</span>
                        <strong>{user?.department || "General Ward"}</strong>
                      </div>
                    </div>
                  </div>

                  <div className="cs-panel" style={{ marginBottom: 0 }}>
                    <div className="cs-panel__header">
                      <div>
                        <h2>Recent Notifications</h2>
                      </div>
                    </div>
                    <div className="cs-detail-list">
                      {notifications.length === 0 ? (
                        <div className="cs-detail-row">
                          <span style={{ color: "var(--cs-text-secondary)" }}>
                            No active notifications right now.
                          </span>
                        </div>
                      ) : (
                        notifications.slice(0, 4).map((note) => (
                          <div key={note.id} className="cs-detail-row">
                            <span style={{ color: "var(--cs-text-secondary)" }}>
                              <strong>{note.title}:</strong> {note.message}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </section>
            </>
          )}
        </>
      )}

      {activePage === "My Tasks" && <StaffTasks />}

      {activePage === "Handover Tasks" && <HandoverTasks />}

      {activePage === "Patient Transfers" && <PatientTransfers />}

      {activePage === "Clinical Operations" && (
        <ClinicalOperationsView role="staff" />
      )}

      {activePage === "Bed Availability & Referrals" && (
        <BedAvailabilityReferralsView role="staff" />
      )}

      {activePage === "Attendance" && <Attendance user={user} />}

      {activePage === "My Profile" && (
        <>
          <PageHeader
            eyebrow="STAFF ACCOUNT"
            title="My Profile"
            subtitle="Your assigned CareSync staff profile and shift details."
          />

          <section className="cs-panel" style={{ maxWidth: 680 }}>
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
              <div className="cs-avatar cs-avatar--lg">{staffInitials}</div>
              <div>
                <h2 style={{ fontSize: 20 }}>{staffName}</h2>
                <p style={{ color: "var(--cs-text-muted)", marginTop: 3 }}>
                  {staffRoleLabel}
                </p>
              </div>
            </div>

            <div className="cs-detail-list">
              <div className="cs-detail-row">
                <span>Name</span>
                <strong>{staffName}</strong>
              </div>
              {user?.staffId && (
                <div className="cs-detail-row">
                  <span>Staff ID</span>
                  <strong>{user.staffId}</strong>
                </div>
              )}
              <div className="cs-detail-row">
                <span>Role</span>
                <strong>{staffRoleLabel}</strong>
              </div>
              <div className="cs-detail-row">
                <span>Department</span>
                <strong>{user?.department || "General Ward"}</strong>
              </div>
              <div className="cs-detail-row">
                <span>Shift</span>
                <strong>{shiftLabel} ({shiftHours})</strong>
              </div>
            </div>
          </section>
        </>
      )}
    </AppShell>
  );
}

export default StaffDashboard;
