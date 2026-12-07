import { useState } from "react";
import AuthLayout from "../../components/AuthLayout";
import AlertBox from "../../components/AlertBox";
import { apiRequest } from "../../services/api";

export default function DoctorAccess({ onLogin, onBack }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const result = await apiRequest("/doctors/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      onLogin(result.doctor);
    } catch (requestError) {
      setError(requestError.message || "Unable to sign in.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      portalBadge="Doctor Portal"
      title="Doctor Sign In"
      subtitle="Sign in with the doctor credentials provided by your hospital administrator."
      onBack={onBack}
      highlightTitle="Clinical Consultation Workspace"
      highlightText="Review patient requests, consultation schedules, and shift handover summaries."
      footer={
        <span>
          Authorized CareSync Doctors only. Contact your CareSync Administrator for account setup.
        </span>
      }
    >
      <form className="cs-form" onSubmit={submit}>
        <div className="cs-field">
          <label htmlFor="doc-email">Email Address</label>
          <input
            id="doc-email"
            className="cs-input"
            name="email"
            type="email"
            autoComplete="username"
            placeholder="doctor@caresync.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </div>

        <div className="cs-field">
          <label htmlFor="doc-password">Password</label>
          <div className="cs-password-wrap">
            <input
              id="doc-password"
              className="cs-input"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Enter password"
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
          {loading ? "Signing in..." : "Sign in to Doctor Portal"}
        </button>
      </form>
    </AuthLayout>
  );
}
