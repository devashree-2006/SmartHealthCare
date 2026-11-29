import { useState } from "react";
import AuthLayout from "../../components/AuthLayout";
import AlertBox from "../../components/AlertBox";
import { apiRequest } from "../../services/api";

function AdminAccess({ onLogin, onBack }) {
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
      const admin = await apiRequest("/auth/admin-login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      onLogin(admin);
    } catch (err) {
      setError(err.message || "Unable to sign in.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      portalBadge="Admin Portal"
      title="Administrator Sign In"
      subtitle="Use the administrator account configured for this CareSync hospital server."
      onBack={onBack}
      highlightTitle="Hospital Operations Control"
      highlightText="Oversee bed capacity, staff rosters, bottleneck alerts, and audit activity."
      footer={
        <span>Authorized CareSync Administrators only.</span>
      }
    >
      <form className="cs-form" onSubmit={submit}>
        <div className="cs-field">
          <label htmlFor="admin-email">Administrator Email</label>
          <input
            id="admin-email"
            className="cs-input"
            type="email"
            autoComplete="username"
            placeholder="admin@caresync.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </div>

        <div className="cs-field">
          <label htmlFor="admin-password">Password</label>
          <div className="cs-password-wrap">
            <input
              id="admin-password"
              className="cs-input"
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
          {loading ? "Signing in..." : "Sign in to Admin Portal"}
        </button>
      </form>
    </AuthLayout>
  );
}

export default AdminAccess;
