import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  BrowserRouter,
  Routes,
  Route,
  useLocation,
  useNavigate,
} from "react-router-dom";

import PatientDashboard from "./pages/Patient/PatientDashboard";
import Appointments from "./pages/Patient/Appointments";
import MedicalRecords from "./pages/Patient/MedicalRecords";
import IndoorNavigation from "./pages/Patient/IndoorNavigation";
import PatientFeedback from "./pages/Patient/PatientFeedback";
import EmergencySupport from "./pages/Patient/EmergencySupport";
import PatientProfile from "./pages/Patient/PatientProfile";
import BedAvailabilityReferralsView from "./components/referrals/BedAvailabilityReferralsView";

import PatientLogin from "./pages/Patient/PatientLogin";
import PatientRegister from "./pages/Patient/PatientRegister";
import DoctorDashboard from "./pages/Doctor/DoctorDashboard";
import DoctorAccess from "./pages/Doctor/DoctorAccess";
import AdminAccess from "./pages/Admin/AdminAccess";
import AdminDashboard from "./pages/Admin/AdminDashboard";
import StaffAccess from "./pages/Staff/StaffAccess";
import StaffDashboard from "./pages/Staff/StaffDashboard";

import AppShell from "./components/AppShell";
import AlertBox from "./components/AlertBox";
import AuthLayout from "./components/AuthLayout";
import CareSyncLogo from "./components/CareSyncLogo";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  BedIcon,
  CalendarIcon,
  ClipboardIcon,
  DashboardIcon,
  FileTextIcon,
  GlobeIcon,
  MessageSquareIcon,
  NavigationIcon,
  ShieldIcon,
  StethoscopeIcon,
  UserIcon,
} from "./components/Icons";
import { apiRequest } from "./services/api";

import "./App.css";

import { useNotifications } from "./services/useNotifications";

function PatientPortalLayout({ user, onLogout, onUserUpdate }) {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const { notifications, markRead } = useNotifications(true);

  const menuItems = [
    { id: "dashboard", to: "/", end: true, label: t("dashboard"), icon: DashboardIcon },
    { id: "profile", to: "/profile", label: t("profile"), icon: UserIcon },
    { id: "appointments", to: "/appointments", label: t("appointments"), icon: CalendarIcon },
    { id: "records", to: "/records", label: t("records"), icon: FileTextIcon },
    {
      id: "referrals",
      to: "/referrals",
      label: "Bed Availability & Referrals",
      icon: BedIcon,
    },
    { id: "navigation", to: "/navigation", label: t("navigation"), icon: NavigationIcon },
    { id: "feedback", to: "/feedback", label: t("feedback"), icon: MessageSquareIcon },
    { id: "emergency", to: "/emergency", label: t("emergency"), icon: AlertTriangleIcon },
  ];

  const activeRoute = menuItems.find((item) =>
    item.end
      ? location.pathname === item.to
      : location.pathname.startsWith(item.to)
  );

  const initials =
    user?.fullName
      ?.split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join("") || "P";

  const languageSelector = (
    <label className="cs-lang-select">
      <GlobeIcon size={15} />
      <select
        aria-label={t("language")}
        value={i18n.resolvedLanguage || "en"}
        onChange={(event) => i18n.changeLanguage(event.target.value)}
      >
        <option value="en">English</option>
        <option value="kn">ಕನ್ನಡ</option>
        <option value="hi">हिन्दी</option>
        <option value="mr">मराठी</option>
      </select>
    </label>
  );

  return (
    <AppShell
      portalName={t("patientPortal")}
      portalKey="patient"
      menuLabel={t("patientMenu")}
      navItems={menuItems}
      currentSectionTitle={activeRoute?.label || t("dashboard")}
      user={{
        name: user?.fullName || "Patient",
        subtitle: "Patient Account",
        initials,
      }}
      onLogout={onLogout}
      onProfileClick={() => navigate("/profile")}
      helpTitle={t("needAssistance")}
      helpText={t("assistanceText")}
      topbarExtra={languageSelector}
      notifications={notifications}
      onMarkNotificationRead={markRead}
    >
      <Routes>
        <Route path="/" element={<PatientDashboard user={user} />} />
        <Route path="/appointments" element={<Appointments user={user} />} />
        <Route path="/records" element={<MedicalRecords />} />
        <Route
          path="/referrals"
          element={<BedAvailabilityReferralsView role="patient" />}
        />
        <Route path="/navigation" element={<IndoorNavigation />} />
        <Route path="/feedback" element={<PatientFeedback />} />
        <Route path="/emergency" element={<EmergencySupport />} />
        <Route
          path="/profile"
          element={<PatientProfile onProfileUpdated={onUserUpdate} />}
        />
      </Routes>
    </AppShell>
  );
}

function PortalSelector({ onSelect }) {
  const portals = [
    {
      id: "patient",
      title: "Patient Portal",
      description: "Book appointments, view records, and navigate CareSync.",
      icon: UserIcon,
    },
    {
      id: "doctor",
      title: "Doctor Portal",
      description: "Manage consultations, patient details, and handovers.",
      icon: StethoscopeIcon,
    },
    {
      id: "staff",
      title: "Staff Portal",
      description: "Track assigned tasks, ward transfers, and attendance.",
      icon: ClipboardIcon,
    },
    {
      id: "admin",
      title: "Admin Portal",
      description: "Monitor beds, staff rosters, analytics, and alerts.",
      icon: ShieldIcon,
    },
  ];

  return (
    <AuthLayout
      title="Welcome to CareSync"
      subtitle="Select your role portal to sign in and access your workspace."
      portalBadge="Unified Healthcare Platform"
      footer={
        <span>
          CareSync Hospital Management · Role-based clinical &amp; operational access
        </span>
      }
    >
      <div className="cs-portal-grid">
        {portals.map((portal) => {
          const PortalIcon = portal.icon;
          return (
            <button
              key={portal.id}
              type="button"
              className="cs-portal-btn"
              onClick={() => onSelect(portal.id)}
            >
              <span className="cs-portal-btn__icon">
                <PortalIcon size={20} />
              </span>
              <span className="cs-portal-btn__info">
                <strong>{portal.title}</strong>
                <span>{portal.description}</span>
              </span>
              <span className="cs-portal-btn__arrow">
                <ArrowRightIcon size={17} />
              </span>
            </button>
          );
        })}
      </div>
    </AuthLayout>
  );
}

function App() {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [showRegister, setShowRegister] = useState(false);
  const [selectedPortal, setSelectedPortal] = useState(null);
  const [logoutError, setLogoutError] = useState("");

  const refreshSession = async () => {
    try {
      const currentUser = await apiRequest("/auth/me");
      setUser(currentUser);
      setSelectedPortal(currentUser.role);
      return currentUser;
    } catch {
      setUser(null);
      return null;
    } finally {
      setCheckingAuth(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    apiRequest("/auth/me")
      .then((currentUser) => {
        if (!cancelled) {
          setUser(currentUser);
          setSelectedPortal(currentUser.role);
        }
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setCheckingAuth(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleAuthenticated = async (fallbackUser) => {
    const verified = await refreshSession();
    if (!verified && fallbackUser) {
      setUser(fallbackUser);
      setSelectedPortal(fallbackUser.role);
    }
  };

  const handleLogout = async () => {
    try {
      setLogoutError("");
      await apiRequest("/auth/logout", { method: "POST" });
      setUser(null);
      setShowRegister(false);
      setSelectedPortal(null);
    } catch (error) {
      console.error("Logout failed:", error.message);
      setLogoutError("Unable to log out right now. Please try again.");
    }
  };

  return (
    <BrowserRouter>
      {logoutError && (
        <div
          style={{
            position: "fixed",
            bottom: 16,
            right: 16,
            zIndex: 1200,
            maxWidth: 420,
          }}
        >
          <AlertBox
            tone="danger"
            message={logoutError}
            onDismiss={() => setLogoutError("")}
          />
        </div>
      )}
      {checkingAuth ? (
        <div className="cs-loading-screen">
          <CareSyncLogo size="lg" subtitle="Smart Healthcare" />
          <div className="cs-spinner" aria-hidden="true" />
          <p>Loading CareSync workspace...</p>
        </div>
      ) : user?.role === "patient" ? (
        <PatientPortalLayout
          user={user}
          onLogout={handleLogout}
          onUserUpdate={setUser}
        />
      ) : user?.role === "doctor" ? (
        <DoctorDashboard user={user} onLogout={handleLogout} />
      ) : user?.role === "admin" ? (
        <AdminDashboard
          user={user}
          onLogout={handleLogout}
          onUserUpdate={(updatedAdmin) =>
            setUser((prev) => (prev ? { ...prev, ...updatedAdmin } : updatedAdmin))
          }
        />
      ) : user?.role === "staff" ? (
        <StaffDashboard onLogout={handleLogout} user={user} />
      ) : selectedPortal === "patient" ? (
        showRegister ? (
          <PatientRegister
            onRegister={handleAuthenticated}
            onGoToLogin={() => setShowRegister(false)}
            onGoToPortal={() => {
              setSelectedPortal(null);
              setShowRegister(false);
            }}
          />
        ) : (
          <PatientLogin
            onLogin={handleAuthenticated}
            onGoToRegister={() => setShowRegister(true)}
            onGoToPortal={() => setSelectedPortal(null)}
          />
        )
      ) : selectedPortal === "doctor" ? (
        <DoctorAccess
          onLogin={handleAuthenticated}
          onBack={() => setSelectedPortal(null)}
        />
      ) : selectedPortal === "admin" ? (
        <AdminAccess
          onLogin={handleAuthenticated}
          onBack={() => setSelectedPortal(null)}
        />
      ) : selectedPortal === "staff" ? (
        <StaffAccess
          onLogin={handleAuthenticated}
          onBack={() => setSelectedPortal(null)}
        />
      ) : (
        <PortalSelector onSelect={setSelectedPortal} />
      )}
    </BrowserRouter>
  );
}

export default App;
