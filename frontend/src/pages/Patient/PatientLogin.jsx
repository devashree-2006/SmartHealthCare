import { useState } from "react";
import AuthLayout from "../../components/AuthLayout";
import AlertBox from "../../components/AlertBox";
import { apiRequest } from "../../services/api";

function PatientLogin({ onLogin, onGoToRegister, onGoToPortal }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const data = await apiRequest("/patients/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });

      onLogin(data.patient);
    } catch (err) {
      setError(err.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      portalBadge="Patient Portal"
      title="Patient Sign In"
      subtitle="Welcome back! Sign in to view appointments, records, and hospital services."
      onBack={onGoToPortal}
      highlightTitle="Connected Patient Experience"
      highlightText="Manage consultations, medical records, and indoor hospital navigation."
      footer={
        <span>
          Don&apos;t have an account?{" "}
          <button type="button" onClick={onGoToRegister}>
            Create an account
          </button>
        </span>
      }
    >
      <form className="cs-form" onSubmit={handleLogin}>
        <div className="cs-field">
          <label htmlFor="patient-email">Email Address</label>
          <input
            id="patient-email"
            className="cs-input"
            type="email"
            autoComplete="email"
            placeholder="Enter your email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </div>

        <div className="cs-field">
          <label htmlFor="patient-password">Password</label>
          <div className="cs-password-wrap">
            <input
              id="patient-password"
              className="cs-input"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
            <button
              type="button"
              className="cs-password-toggle"
              onClick={() => setShowPassword((prev) => !prev)}
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        {error && <AlertBox tone="danger" message={error} />}

        <button
          type="submit"
          className="cs-btn cs-btn--primary cs-btn--full"
          disabled={loading}
        >
          {loading ? "Signing in..." : "Sign in to Patient Portal"}
        </button>
      </form>
    </AuthLayout>
  );
}

export default PatientLogin;
