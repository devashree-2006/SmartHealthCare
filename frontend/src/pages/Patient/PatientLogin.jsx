import { useState } from "react";
import AuthLayout from "../../components/AuthLayout";
import AlertBox from "../../components/AlertBox";
import { apiRequest } from "../../services/api";

function PatientLogin({ onLogin, onGoToRegister, onGoToPortal }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [infoMessage, setInfoMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [verifyMode, setVerifyMode] = useState(false);
  const [verifyOtp, setVerifyOtp] = useState("");
  const [resending, setResending] = useState(false);

  const handleLogin = async (event) => {
    event.preventDefault();
    setError("");
    setInfoMessage("");
    setLoading(true);

    try {
      const data = await apiRequest("/patients/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });

      onLogin(data.patient);
    } catch (err) {
      setError(err.message || "Login failed");
      if (err.data?.requiresEmailVerification) {
        setVerifyMode(true);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (event) => {
    event.preventDefault();
    setError("");
    setInfoMessage("");
    if (!/^\d{6}$/.test(verifyOtp.trim())) {
      setError("Please enter the 6-digit verification code sent to your email.");
      return;
    }

    setLoading(true);
    try {
      const data = await apiRequest("/patients/verify-email-otp", {
        method: "POST",
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          otp: verifyOtp.trim(),
        }),
      });
      onLogin(data.patient);
    } catch (err) {
      setError(err.message || "Unable to verify OTP.");
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setError("");
    setInfoMessage("");
    setResending(true);
    try {
      const data = await apiRequest("/patients/resend-email-otp", {
        method: "POST",
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      setInfoMessage(data.message || "A new verification code has been sent.");
    } catch (err) {
      setError(err.message || "Unable to resend OTP.");
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthLayout
      portalBadge="Patient Portal"
      title={verifyMode ? "Verify Your Email" : "Patient Sign In"}
      subtitle={
        verifyMode
          ? `Your account (${email}) requires email verification before signing in.`
          : "Welcome back! Sign in to view appointments, records, and hospital services."
      }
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
      {verifyMode ? (
        <form className="cs-form" onSubmit={handleVerifyOtp}>
          {infoMessage && <AlertBox tone="success" message={infoMessage} />}
          {error && <AlertBox tone="danger" message={error} />}

          <div className="cs-field">
            <label htmlFor="login-verify-otp">6-Digit Email OTP</label>
            <input
              id="login-verify-otp"
              className="cs-input"
              inputMode="numeric"
              maxLength={6}
              placeholder="Enter 6-digit OTP"
              value={verifyOtp}
              onChange={(event) =>
                setVerifyOtp(event.target.value.replace(/\D/g, "").slice(0, 6))
              }
              required
            />
          </div>

          <button
            type="submit"
            className="cs-btn cs-btn--primary cs-btn--full"
            disabled={loading}
          >
            {loading ? "Verifying..." : "Verify & Sign In"}
          </button>

          <div
            className="cs-form-actions"
            style={{ justifyContent: "space-between", marginTop: 12 }}
          >
            <button
              type="button"
              className="cs-btn cs-btn--secondary cs-btn--sm"
              disabled={resending}
              onClick={handleResendOtp}
            >
              {resending ? "Sending..." : "Send / Resend OTP"}
            </button>
            <button
              type="button"
              className="cs-btn cs-btn--soft cs-btn--sm"
              onClick={() => {
                setVerifyMode(false);
                setError("");
                setInfoMessage("");
              }}
            >
              Back to Sign In
            </button>
          </div>
        </form>
      ) : (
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
      )}
    </AuthLayout>
  );
}

export default PatientLogin;
