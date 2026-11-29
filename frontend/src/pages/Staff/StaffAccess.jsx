import { useState } from "react";
import AuthLayout from "../../components/AuthLayout";
import AlertBox from "../../components/AlertBox";
import { apiRequest } from "../../services/api";

function StaffAccess({ onLogin, onBack }) {
  const [staffId, setStaffId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const user = await apiRequest("/auth/staff-login", {
        method: "POST",
        body: JSON.stringify({ staffId, password }),
      });
      onLogin(user);
    } catch (loginError) {
      setError(loginError.message || "Unable to sign in.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      portalBadge="Staff Portal"
      title="Staff Sign In"
      subtitle="Sign in with the staff credentials provided by your hospital administrator."
      onBack={onBack}
      highlightTitle="Ward & Shift Operations"
      highlightText="Manage daily duties, shift handovers, patient transfers, and attendance."
      footer={
        <span>Need credential assistance? Contact your CareSync Administrator.</span>
      }
    >
      <form className="cs-form" onSubmit={handleSubmit}>
        <div className="cs-field">
          <label htmlFor="staff-id">Staff ID</label>
          <input
            id="staff-id"
            className="cs-input"
            autoComplete="username"
            placeholder="e.g. STF-101"
            required
            value={staffId}
            onChange={(event) => setStaffId(event.target.value)}
          />
        </div>

        <div className="cs-field">
          <label htmlFor="staff-password">Password</label>
          <div className="cs-password-wrap">
            <input
              id="staff-password"
              className="cs-input"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Enter password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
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
          {loading ? "Signing in..." : "Sign in to Staff Portal"}
        </button>
      </form>
    </AuthLayout>
  );
}

export default StaffAccess;
