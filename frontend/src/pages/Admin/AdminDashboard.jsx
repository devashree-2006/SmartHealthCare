import { useEffect, useState, useCallback } from "react";
import AppShell from "../../components/AppShell";
import PageHeader from "../../components/PageHeader";
import StatCard from "../../components/StatCard";
import AlertBox from "../../components/AlertBox";
import {
  ActivityIcon,
  AlertTriangleIcon,
  ArrowRightIcon,
  BarChartIcon,
  BedIcon,
  BuildingIcon,
  CheckCircleIcon,
  ClipboardIcon,
  DashboardIcon,
  HeartPulseIcon,
  RefreshIcon,
  ShieldIcon,
  StethoscopeIcon,
  TransferIcon,
  UsersIcon,
} from "../../components/Icons";

import BedManagement from "./BedManagement";
import StaffManagement from "./StaffManagement";
import StaffTaskManagement from "./StaffTaskManagement";
import DoctorManagement from "./DoctorManagement";
import AdminAccountsView from "./AdminAccountsView";
import ResourceAnalytics from "./ResourceAnalytics";
import BottleneckAlerts from "./BottleneckAlerts";
import ActivityLog from "./ActivityLog";
import DepartmentsWardsView from "./DepartmentsWardsView";
import ClinicalOperationsView from "../Shared/ClinicalOperationsView";
import ExternalHospitalsPanel from "../../components/referrals/ExternalHospitalsPanel";
import BedAvailabilityReferralsView from "../../components/referrals/BedAvailabilityReferralsView";

import {
  getAdminDashboardStats,
  getBottleneckAlerts,
} from "../../services/adminApi";
import {
  getAdminAiInsights,
  getBedOccupancyForecast,
} from "../../services/careSyncApi";
import { useNotifications } from "../../services/useNotifications";

const initialStats = {
  beds: {
    total: 0,
    available: 0,
    occupied: 0,
  },
  staff: {
    total: 0,
    onDuty: 0,
    offDuty: 0,
  },
  patients: 0,
  doctors: 0,
  appointments: 0,
  admissions: { active: 0 },
  departments: 0,
  hospitals: 0,
  referrals: { total: 0, pending: 0 },
};

const adminMenuItems = [
  { id: "Dashboard", label: "Dashboard", icon: DashboardIcon },
  { id: "Bed Management", label: "Bed Management", icon: BedIcon },
  { id: "Departments & Wards", label: "Departments & Wards", icon: BuildingIcon },
  { id: "Clinical Operations", label: "Patients, Admissions & Alerts", icon: HeartPulseIcon },
  { id: "External Hospitals", label: "External Hospitals", icon: BuildingIcon },
  {
    id: "Bed Availability & Referrals",
    label: "Bed Availability & Referrals",
    icon: TransferIcon,
  },
  { id: "Staff Management", label: "Staff Management", icon: UsersIcon },
  { id: "Staff Tasks", label: "Staff Tasks", icon: ClipboardIcon },
  { id: "Doctor Management", label: "Doctor Management", icon: StethoscopeIcon },
  { id: "Admin Accounts", label: "Admin Accounts", icon: ShieldIcon },
  { id: "Resource Analytics", label: "Resource Analytics", icon: BarChartIcon },
  { id: "Bottleneck Alerts", label: "Bottleneck Alerts", icon: AlertTriangleIcon },
  { id: "Activity Log", label: "Activity Log", icon: ClipboardIcon },
];

function AdminDashboard({ user, onLogout, onUserUpdate }) {
  const [activeSection, setActiveSection] = useState("Dashboard");
  const [dashboardStats, setDashboardStats] = useState(initialStats);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState("");
  const [bedForecast, setBedForecast] = useState(null);
  const [aiInsights, setAiInsights] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const { notifications, markRead } = useNotifications(true);

  const fetchDashboardData = useCallback(async () => {
    try {
      setError("");
      setLoading(true);

      const [statsData, alertsData, forecastData] = await Promise.all([
        getAdminDashboardStats(),
        getBottleneckAlerts(),
        getBedOccupancyForecast(7).catch(() => null),
      ]);

      setDashboardStats({
        beds: {
          total: Number(statsData?.beds?.total) || 0,
          available: Number(statsData?.beds?.available) || 0,
          occupied: Number(statsData?.beds?.occupied) || 0,
        },
        staff: {
          total: Number(statsData?.staff?.total) || 0,
          onDuty: Number(statsData?.staff?.onDuty) || 0,
          offDuty: Number(statsData?.staff?.offDuty) || 0,
        },
        patients: Number(statsData?.patients) || 0,
        doctors: Number(statsData?.doctors) || 0,
        appointments: Number(statsData?.appointments) || 0,
        admissions: {
          active: Number(statsData?.admissions?.active) || 0,
        },
        departments: Number(statsData?.departments) || 0,
        hospitals: Number(statsData?.hospitals) || 0,
        referrals: {
          total: Number(statsData?.referrals?.total) || 0,
          pending: Number(statsData?.referrals?.pending) || 0,
        },
      });

      setAlerts(Array.isArray(alertsData) ? alertsData : []);
      setBedForecast(forecastData);
      setLastUpdated(new Date().toLocaleTimeString("en-IN"));
    } catch (err) {
      console.error("Unable to load dashboard:", err);
      setError("Unable to load dashboard data. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  const handleGenerateAiInsights = async () => {
    setAiLoading(true);
    setAiError("");
    try {
      const data = await getAdminAiInsights();
      setAiInsights(data);
    } catch (err) {
      setAiError(
        err.message ||
          "Unable to generate AI operational insights. Live dashboard metrics remain active."
      );
    } finally {
      setAiLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [statsData, alertsData, forecastData] = await Promise.all([
          getAdminDashboardStats(),
          getBottleneckAlerts(),
          getBedOccupancyForecast(7).catch(() => null),
        ]);

        if (cancelled) return;

        setDashboardStats({
          beds: {
            total: Number(statsData?.beds?.total) || 0,
            available: Number(statsData?.beds?.available) || 0,
            occupied: Number(statsData?.beds?.occupied) || 0,
          },
          staff: {
            total: Number(statsData?.staff?.total) || 0,
            onDuty: Number(statsData?.staff?.onDuty) || 0,
            offDuty: Number(statsData?.staff?.offDuty) || 0,
          },
          patients: Number(statsData?.patients) || 0,
          doctors: Number(statsData?.doctors) || 0,
          appointments: Number(statsData?.appointments) || 0,
          admissions: {
            active: Number(statsData?.admissions?.active) || 0,
          },
          departments: Number(statsData?.departments) || 0,
          hospitals: Number(statsData?.hospitals) || 0,
          referrals: {
            total: Number(statsData?.referrals?.total) || 0,
            pending: Number(statsData?.referrals?.pending) || 0,
          },
        });

        setAlerts(Array.isArray(alertsData) ? alertsData : []);
        setBedForecast(forecastData);
        setLastUpdated(new Date().toLocaleTimeString("en-IN"));
      } catch (err) {
        console.error("Unable to load dashboard:", err);
        if (!cancelled) {
          setError("Unable to load dashboard data. Please try again.");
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

  const totalBeds = dashboardStats.beds.total;
  const availableBeds = dashboardStats.beds.available;
  const occupiedBeds = dashboardStats.beds.occupied;

  const totalStaff = dashboardStats.staff.total;
  const onDutyStaff = dashboardStats.staff.onDuty;
  const offDutyStaff = dashboardStats.staff.offDuty;

  const occupancyRate =
    totalBeds > 0
      ? Math.min(100, Math.round((occupiedBeds / totalBeds) * 100))
      : 0;

  const availabilityRate =
    totalBeds > 0
      ? Math.min(100, Math.round((availableBeds / totalBeds) * 100))
      : 0;

  const staffDutyRate =
    totalStaff > 0
      ? Math.min(100, Math.round((onDutyStaff / totalStaff) * 100))
      : 0;

  const staffOffDutyRate =
    totalStaff > 0
      ? Math.min(100, Math.round((offDutyStaff / totalStaff) * 100))
      : 0;

  const criticalAlerts = alerts.filter(
    (alert) => alert.severity === "Critical"
  ).length;

  const activeAlerts = alerts.filter(
    (alert) => alert.status === "Active"
  ).length;

  const renderActiveSection = () => {
    switch (activeSection) {
      case "Bed Management":
        return <BedManagement />;
      case "Departments & Wards":
        return <DepartmentsWardsView />;
      case "Clinical Operations":
        return <ClinicalOperationsView role="admin" />;
      case "External Hospitals":
        return (
          <>
            <PageHeader
              eyebrow="ADMINISTRATION · PARTNER NETWORK"
              title="External Hospitals"
              subtitle="Register partner hospitals, manage network status, and update reported bed capacity."
            />
            <ExternalHospitalsPanel role="admin" />
          </>
        );
      case "Bed Availability & Referrals":
        return <BedAvailabilityReferralsView role="admin" initialTab="referrals" />;
      case "Staff Management":
        return <StaffManagement />;
      case "Staff Tasks":
        return <StaffTaskManagement />;
      case "Doctor Management":
        return <DoctorManagement />;
      case "Admin Accounts":
        return (
          <AdminAccountsView
            currentUser={user}
            onCurrentAdminUpdated={onUserUpdate}
          />
        );
      case "Resource Analytics":
        return <ResourceAnalytics />;
      case "Bottleneck Alerts":
        return <BottleneckAlerts />;
      case "Activity Log":
        return <ActivityLog />;
      default:
        return null;
    }
  };

  return (
    <AppShell
      portalName="Admin Portal"
      portalKey="admin"
      menuLabel="ADMIN MENU"
      navItems={adminMenuItems.map((item) =>
        item.id === "Bottleneck Alerts" && activeAlerts > 0
          ? { ...item, badge: activeAlerts }
          : item
      )}
      activeItem={activeSection}
      onSelectItem={setActiveSection}
      user={{
        name: user?.name || "Administrator",
        subtitle: user?.department || "Hospital Administrator",
        initials:
          user?.name
            ?.split(" ")
            .filter(Boolean)
            .slice(0, 2)
            .map((p) => p[0].toUpperCase())
            .join("") || "A",
      }}
      onLogout={onLogout}
      helpTitle="Operations Desk"
      helpText="Monitor CareSync hospital beds, rosters, departments, and bottlenecks."
      notifications={notifications}
      onMarkNotificationRead={markRead}
      profileDetails={{
        title: "Administrator Profile",
        hospital: true,
        rows: [
          ...(user?.adminId ? [["Admin ID", user.adminId]] : []),
          ["Name", user?.name || "Administrator"],
          ["Email", user?.email || "Authenticated Session"],
          ["Department", user?.department || "Administration"],
          ["Role", "Hospital Administrator"],
          ["Organization", "CareSync Main Hospital"],
        ],
      }}
    >
      {activeSection === "Dashboard" ? (
        <>
          <PageHeader
            eyebrow="CARESYNC HOSPITAL MANAGEMENT"
            title="Admin Dashboard"
            subtitle="Welcome back! Here's your hospital operations overview."
            actions={
              <>
                <span
                  className={`cs-badge ${
                    error ? "cs-badge--danger" : "cs-badge--success"
                  }`}
                >
                  {error ? "Data Unavailable" : "Data Loaded"}
                </span>

                <button
                  type="button"
                  className="cs-btn cs-btn--primary"
                  onClick={fetchDashboardData}
                  disabled={loading}
                >
                  <RefreshIcon size={15} />
                  <span>{loading ? "Refreshing..." : "Refresh Dashboard"}</span>
                </button>
              </>
            }
          />

          {error && (
            <AlertBox
              tone="danger"
              message={error}
              actionLabel="Retry"
              onAction={fetchDashboardData}
            />
          )}

          {loading ? (
            <div className="cs-panel" style={{ textAlign: "center", padding: 48 }}>
              <div
                className="cs-spinner"
                style={{ margin: "0 auto 12px" }}
                aria-hidden="true"
              />
              <p style={{ color: "var(--cs-text-muted)" }}>
                Loading hospital information...
              </p>
            </div>
          ) : (
            <>
              <section className="cs-hero-banner">
                <div className="cs-hero-banner__copy">
                  <span className="cs-hero-banner__tag">
                    HOSPITAL COMMAND CENTER
                  </span>
                  <h2>Monitor hospital capacity in real time.</h2>
                  <p>
                    Track bed occupancy, staff duty coverage, bottleneck alerts,
                    and operational audit logs across CareSync.
                  </p>
                  <button
                    type="button"
                    className="cs-hero-banner__cta"
                    onClick={() => setActiveSection("Bed Management")}
                  >
                    <span>Manage Hospital Beds</span>
                    <ArrowRightIcon size={15} />
                  </button>
                </div>
                <div className="cs-hero-banner__art" aria-hidden="true">
                  <HeartPulseIcon size={38} />
                </div>
              </section>

              <section className="cs-stats-grid">
                <StatCard
                  title="Total Beds"
                  value={totalBeds.toString()}
                  caption="CareSync Hospital Overview"
                  icon={<BedIcon size={19} />}
                  tone="blue"
                />
                <StatCard
                  title="Available Beds"
                  value={availableBeds.toString()}
                  caption="Ready for allocation"
                  icon={<CheckCircleIcon size={19} />}
                  tone="green"
                />
                <StatCard
                  title="Occupied Beds"
                  value={occupiedBeds.toString()}
                  caption="Currently occupied"
                  icon={<ActivityIcon size={19} />}
                  tone="purple"
                />
                <StatCard
                  title="Staff Members"
                  value={totalStaff.toString()}
                  caption={`${onDutyStaff} currently on duty`}
                  icon={<UsersIcon size={19} />}
                  tone="amber"
                />
              </section>

              <section className="cs-stats-grid">
                <StatCard
                  title="Registered Patients"
                  value={dashboardStats.patients.toString()}
                  caption={`${dashboardStats.appointments} total appointments`}
                  icon={<UsersIcon size={19} />}
                  tone="teal"
                />
                <StatCard
                  title="Medical Doctors"
                  value={dashboardStats.doctors.toString()}
                  caption={`${dashboardStats.departments} active departments`}
                  icon={<StethoscopeIcon size={19} />}
                  tone="blue"
                />
                <StatCard
                  title="Active Admissions"
                  value={dashboardStats.admissions.active.toString()}
                  caption="Inpatient admissions"
                  icon={<HeartPulseIcon size={19} />}
                  tone="purple"
                />
                <StatCard
                  title="Network Referrals"
                  value={dashboardStats.referrals.total.toString()}
                  caption={`${dashboardStats.referrals.pending} pending · ${dashboardStats.hospitals} hospitals`}
                  icon={<TransferIcon size={19} />}
                  tone="amber"
                />
              </section>

              <div className="cs-grid-2">
                <section className="cs-panel" style={{ marginBottom: 0 }}>
                  <div className="cs-panel__header">
                    <div>
                      <h2>Hospital Overview</h2>
                      <p>Current hospital resource utilization.</p>
                    </div>
                    <span className="cs-stat-icon cs-stat-icon--teal">
                      <BarChartIcon size={18} />
                    </span>
                  </div>

                  <div className="cs-stack" style={{ gap: 16 }}>
                    <div>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: 13,
                          marginBottom: 6,
                        }}
                      >
                        <span style={{ color: "var(--cs-text-secondary)" }}>
                          Bed Occupancy
                        </span>
                        <strong>{occupancyRate}%</strong>
                      </div>
                      <div className="cs-progress-track">
                        <div
                          className="cs-progress-fill"
                          style={{ width: `${occupancyRate}%` }}
                        />
                      </div>
                      <p
                        style={{
                          marginTop: 5,
                          fontSize: 11,
                          color: "var(--cs-text-muted)",
                        }}
                      >
                        {occupiedBeds} occupied out of {totalBeds} beds
                      </p>
                    </div>

                    <div>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: 13,
                          marginBottom: 6,
                        }}
                      >
                        <span style={{ color: "var(--cs-text-secondary)" }}>
                          Bed Availability
                        </span>
                        <strong>{availabilityRate}%</strong>
                      </div>
                      <div className="cs-progress-track">
                        <div
                          className="cs-progress-fill cs-progress-fill--success"
                          style={{ width: `${availabilityRate}%` }}
                        />
                      </div>
                      <p
                        style={{
                          marginTop: 5,
                          fontSize: 11,
                          color: "var(--cs-text-muted)",
                        }}
                      >
                        {availableBeds} beds currently available
                      </p>
                    </div>

                    <div
                      style={{
                        borderTop: "1px solid var(--cs-border)",
                        paddingTop: 14,
                      }}
                    >
                      <h3 style={{ fontSize: 14, marginBottom: 12 }}>
                        Staff Availability
                      </h3>

                      <div style={{ marginBottom: 14 }}>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            fontSize: 13,
                            marginBottom: 6,
                          }}
                        >
                          <span style={{ color: "var(--cs-text-secondary)" }}>
                            On Duty
                          </span>
                          <strong>
                            {onDutyStaff} / {totalStaff}
                          </strong>
                        </div>
                        <div className="cs-progress-track">
                          <div
                            className="cs-progress-fill cs-progress-fill--success"
                            style={{ width: `${staffDutyRate}%` }}
                          />
                        </div>
                        <p
                          style={{
                            marginTop: 5,
                            fontSize: 11,
                            color: "var(--cs-text-muted)",
                          }}
                        >
                          {staffDutyRate}% of registered staff
                        </p>
                      </div>

                      <div>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            fontSize: 13,
                            marginBottom: 6,
                          }}
                        >
                          <span style={{ color: "var(--cs-text-secondary)" }}>
                            Off Duty
                          </span>
                          <strong>
                            {offDutyStaff} / {totalStaff}
                          </strong>
                        </div>
                        <div className="cs-progress-track">
                          <div
                            className="cs-progress-fill cs-progress-fill--warning"
                            style={{ width: `${staffOffDutyRate}%` }}
                          />
                        </div>
                        <p
                          style={{
                            marginTop: 5,
                            fontSize: 11,
                            color: "var(--cs-text-muted)",
                          }}
                        >
                          {staffOffDutyRate}% of registered staff
                        </p>
                      </div>
                    </div>
                  </div>
                </section>

                <section className="cs-panel" style={{ marginBottom: 0 }}>
                  <div className="cs-panel__header">
                    <div>
                      <h2>Recent Alerts</h2>
                      <p>Hospital bottleneck monitoring and notifications.</p>
                    </div>
                    <span className="cs-stat-icon cs-stat-icon--amber">
                      <AlertTriangleIcon size={18} />
                    </span>
                  </div>

                  <div className="cs-metric-tiles">
                    <div className="cs-metric-tile">
                      <span>Total Alerts</span>
                      <strong>{alerts.length}</strong>
                    </div>
                    <div className="cs-metric-tile">
                      <span>Critical</span>
                      <strong style={{ color: "var(--cs-danger)" }}>
                        {criticalAlerts}
                      </strong>
                    </div>
                    <div className="cs-metric-tile">
                      <span>Active</span>
                      <strong style={{ color: "var(--cs-warning)" }}>
                        {activeAlerts}
                      </strong>
                    </div>
                  </div>

                  <h3 style={{ fontSize: 14, marginBottom: 12 }}>
                    Latest Notifications
                  </h3>

                  {alerts.length === 0 ? (
                    <div className="cs-empty-state">
                      <div className="cs-empty-state__icon">
                        <CheckCircleIcon size={22} />
                      </div>
                      <h3>No Current Alerts</h3>
                      <p>
                        There are currently no bottleneck alerts to display.
                      </p>
                    </div>
                  ) : (
                    <div className="cs-stack">
                      {alerts.slice(0, 3).map((alert, index) => (
                        <div
                          className="cs-list-card"
                          key={alert._id || alert.id || index}
                        >
                          <span className="cs-stat-icon cs-stat-icon--amber">
                            <AlertTriangleIcon size={16} />
                          </span>
                          <div className="cs-list-card__body">
                            <h3>{alert.title || "Untitled Alert"}</h3>
                            <p>
                              {alert.description || "No description available."}
                            </p>
                            <span className="cs-list-card__meta">
                              {alert.severity || "Unspecified"} ·{" "}
                              {alert.status || "Unknown"}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    className="cs-btn cs-btn--soft cs-btn--full"
                    style={{ marginTop: 18 }}
                    onClick={() => setActiveSection("Bottleneck Alerts")}
                  >
                    <span>View All Alerts</span>
                    <ArrowRightIcon size={14} />
                  </button>
                </section>
              </div>

              <section className="cs-panel" style={{ marginBottom: 0 }}>
                <div className="cs-panel__header">
                  <div>
                    <h2>Resource Summary</h2>
                    <p>Overview of registered hospital resources.</p>
                  </div>
                  <span style={{ fontSize: 12, color: "var(--cs-text-muted)" }}>
                    Last updated:{" "}
                    <strong style={{ color: "var(--cs-text)" }}>
                      {lastUpdated || "Not updated yet"}
                    </strong>
                  </span>
                </div>

                <div className="cs-metric-tiles">
                  <div className="cs-metric-tile">
                    <span>Patients & Doctors</span>
                    <strong style={{ fontSize: 15 }}>
                      {dashboardStats.patients} patients · {dashboardStats.doctors}{" "}
                      doctors
                    </strong>
                  </div>
                  <div className="cs-metric-tile">
                    <span>Admissions & Appointments</span>
                    <strong style={{ fontSize: 15 }}>
                      {dashboardStats.admissions.active} admitted ·{" "}
                      {dashboardStats.appointments} appts
                    </strong>
                  </div>
                  <div className="cs-metric-tile">
                    <span>Departments & Hospitals</span>
                    <strong style={{ fontSize: 15 }}>
                      {dashboardStats.departments} depts ·{" "}
                      {dashboardStats.hospitals} hospitals
                    </strong>
                  </div>
                  <div className="cs-metric-tile">
                    <span>Network Referrals</span>
                    <strong style={{ fontSize: 15 }}>
                      {dashboardStats.referrals.total} total (
                      {dashboardStats.referrals.pending} pending)
                    </strong>
                  </div>
                </div>
              </section>

              <div className="cs-grid-2" style={{ marginTop: 22, marginBottom: 0 }}>
                <section className="cs-panel" style={{ marginBottom: 0 }}>
                  <div className="cs-panel__header">
                    <div>
                      <h2>AI Operational Insights</h2>
                      <p>
                        Anonymized aggregate analysis via Gemini — separated from verified KPIs.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="cs-btn cs-btn--primary cs-btn--sm"
                      disabled={aiLoading}
                      onClick={handleGenerateAiInsights}
                    >
                      <ShieldIcon size={14} />
                      <span>
                        {aiLoading
                          ? "Analyzing..."
                          : aiInsights
                          ? "Refresh AI Insights"
                          : "Generate AI Insights"}
                      </span>
                    </button>
                  </div>

                  {aiError && (
                    <AlertBox
                      tone="warning"
                      title="AI Insights Unavailable"
                      message={aiError}
                      onDismiss={() => setAiError("")}
                    />
                  )}

                  {!aiInsights ? (
                    <div className="cs-empty-state">
                      <h3>On-Demand AI Operational Analysis</h3>
                      <p>
                        Click &ldquo;Generate AI Insights&rdquo; to send anonymized hospital
                        capacity and workload aggregates to Gemini for bottleneck highlights and
                        practical suggestions.
                      </p>
                    </div>
                  ) : (
                    <div className="cs-stack" style={{ gap: 12 }}>
                      <div className="cs-list-card__top">
                        <span className="cs-badge cs-badge--info">
                          AI-Generated Advisory · {aiInsights.model}
                        </span>
                        <span className="cs-muted">
                          {new Date(aiInsights.generatedAt).toLocaleTimeString("en-IN")}
                        </span>
                      </div>

                      <AlertBox tone="info" message={aiInsights.disclaimer} />

                      <div
                        style={{
                          padding: 12,
                          borderRadius: "var(--cs-radius-sm)",
                          background: "var(--cs-surface-subtle)",
                          border: "1px solid var(--cs-border)",
                        }}
                      >
                        <strong style={{ fontSize: 12, display: "block", marginBottom: 4 }}>
                          Verified Snapshot Sent (Anonymized)
                        </strong>
                        <p className="cs-muted">
                          Beds: {aiInsights.factsSnapshot?.occupiedBeds ?? occupiedBeds}/
                          {aiInsights.factsSnapshot?.totalBeds ?? totalBeds} (
                          {aiInsights.factsSnapshot?.occupancyRatePct ?? occupancyRate}%) · Active
                          Admissions: {aiInsights.factsSnapshot?.activeAdmissions ?? 0} · On-Duty
                          Staff: {aiInsights.factsSnapshot?.onDutyStaff ?? onDutyStaff}/
                          {aiInsights.factsSnapshot?.totalStaff ?? totalStaff} · Open Appt Queue:{" "}
                          {(aiInsights.factsSnapshot?.waitingAppointments ?? 0) +
                            (aiInsights.factsSnapshot?.confirmedAppointments ?? 0)}
                        </p>
                      </div>

                      <p style={{ fontSize: 13, lineHeight: 1.55 }}>
                        {aiInsights.insights?.executiveSummary}
                      </p>

                      {aiInsights.insights?.resourceShortages?.length > 0 && (
                        <div>
                          <strong style={{ fontSize: 12 }}>Possible Resource Shortages</strong>
                          <ul style={{ margin: "4px 0 0 18px", fontSize: 12, color: "var(--cs-text-secondary)" }}>
                            {aiInsights.insights.resourceShortages.map((item, idx) => (
                              <li key={idx}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {aiInsights.insights?.bottlenecks?.length > 0 && (
                        <div>
                          <strong style={{ fontSize: 12 }}>Workload &amp; Bottlenecks</strong>
                          <ul style={{ margin: "4px 0 0 18px", fontSize: 12, color: "var(--cs-text-secondary)" }}>
                            {aiInsights.insights.bottlenecks.map((item, idx) => (
                              <li key={idx}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {aiInsights.insights?.recommendations?.length > 0 && (
                        <div>
                          <strong style={{ fontSize: 12 }}>AI Practical Suggestions</strong>
                          <ul style={{ margin: "4px 0 0 18px", fontSize: 12, color: "var(--cs-text-secondary)" }}>
                            {aiInsights.insights.recommendations.map((item, idx) => (
                              <li key={idx}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </section>

                <section className="cs-panel" style={{ marginBottom: 0 }}>
                  <div className="cs-panel__header">
                    <div>
                      <h2>Bed Occupancy Forecast</h2>
                      <p>7-day capacity projection from CareSync records.</p>
                    </div>
                    <span
                      className={`cs-badge ${
                        bedForecast?.sufficiency?.sufficient
                          ? "cs-badge--success"
                          : "cs-badge--warning"
                      }`}
                    >
                      {bedForecast?.sufficiency?.sufficient
                        ? "Historical Trend"
                        : "Heuristic Baseline (Non-ML)"}
                    </span>
                  </div>

                  {!bedForecast ? (
                    <p className="cs-muted">Forecast preview unavailable.</p>
                  ) : (
                    <div className="cs-stack" style={{ gap: 12 }}>
                      <div className="cs-metric-tiles">
                        <div className="cs-metric-tile">
                          <span>Current Rate</span>
                          <strong>{bedForecast.summary?.currentOccupancyRatePct ?? occupancyRate}%</strong>
                        </div>
                        <div className="cs-metric-tile">
                          <span>Day +7 Est.</span>
                          <strong>{bedForecast.summary?.projectedEndOccupancyRatePct ?? occupancyRate}%</strong>
                        </div>
                        <div className="cs-metric-tile">
                          <span>Peak Est.</span>
                          <strong>{bedForecast.summary?.peakProjectedOccupancyRatePct ?? occupancyRate}%</strong>
                        </div>
                      </div>

                      <AlertBox
                        tone={bedForecast.sufficiency?.sufficient ? "info" : "warning"}
                        message={bedForecast.basis}
                      />

                      <p className="cs-muted">
                        <strong>Model note:</strong> {bedForecast.modelType}.{" "}
                        {bedForecast.limitations?.[0]}
                      </p>

                      <button
                        type="button"
                        className="cs-btn cs-btn--soft cs-btn--full"
                        onClick={() => setActiveSection("Resource Analytics")}
                      >
                        <span>Open 7-Day Forecast &amp; Wait-Time Analytics</span>
                        <ArrowRightIcon size={14} />
                      </button>
                    </div>
                  )}
                </section>
              </div>
            </>
          )}
        </>
      ) : (
        renderActiveSection()
      )}
    </AppShell>
  );
}

export default AdminDashboard;
