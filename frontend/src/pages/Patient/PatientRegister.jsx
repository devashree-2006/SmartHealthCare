import { useEffect, useState } from "react";
import AuthLayout from "../../components/AuthLayout";
import AlertBox from "../../components/AlertBox";
import { apiRequest } from "../../services/api";

const STRICT_EMAIL_REGEX =
  /^(?!.*\.\.)[a-zA-Z0-9._%+-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*\.[A-Za-z]{2,}$/;

function PatientRegister({ onRegister, onGoToLogin, onGoToPortal }) {
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    password: "",
    phone: "",
    age: "",
    gender: "",
    address: "",
    bloodGroup: "",
  });

  const [step, setStep] = useState("register");
  const [pendingEmail, setPendingEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [offerExistingVerify, setOfferExistingVerify] = useState(false);

  const [error, setError] = useState("");
  const [infoMessage, setInfoMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleChange = (event) => {
    setForm({ ...form, [event.target.name]: event.target.value });
  };

  const handleRegister = async (event) => {
    event.preventDefault();
    setError("");
    setInfoMessage("");
    setOfferExistingVerify(false);

    const normalizedEmail = form.email.trim().toLowerCase();
    if (!STRICT_EMAIL_REGEX.test(normalizedEmail)) {
      setError("Please enter a valid email address (for example, name@example.com).");
      return;
    }

    setLoading(true);
    try {
      const data = await apiRequest("/patients/register", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          email: normalizedEmail,
          age: form.age ? Number(form.age) : undefined,
        }),
      });

      if (data.requiresEmailVerification) {
        setPendingEmail(data.email || normalizedEmail);
        setOtp("");
        setResendCooldown(Number(data.resendCooldownSeconds ?? 30));
        setInfoMessage(
          data.message ||
            "Verification OTP sent to your email address. Please enter the 6-digit code within 5 minutes."
        );
        setStep("otp");
      } else if (data.patient) {
        onRegister(data.patient);
      }
    } catch (err) {
      if (err.data?.requiresEmailVerification) {
        setPendingEmail(err.data.email || normalizedEmail);
        setOfferExistingVerify(true);
      }
      setError(err.message || "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (event) => {
    event.preventDefault();
    setError("");
    setInfoMessage("");

    const cleanOtp = otp.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setError("Please enter the 6-digit verification code sent to your email.");
      return;
    }

    setLoading(true);
    try {
      const data = await apiRequest("/patients/verify-email-otp", {
        method: "POST",
        body: JSON.stringify({
          email: pendingEmail,
          otp: cleanOtp,
        }),
      });
      onRegister(data.patient);
    } catch (err) {
      setError(err.message || "Unable to verify OTP.");
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async (switchToOtpScreen = false) => {
    if (!pendingEmail || resending) return;
    setResending(true);
    setError("");
    setInfoMessage("");

    try {
      const data = await apiRequest("/patients/resend-email-otp", {
        method: "POST",
        body: JSON.stringify({ email: pendingEmail }),
      });
      setResendCooldown(Number(data.resendCooldownSeconds ?? 30));
      setInfoMessage(
        data.message || "A new verification code has been sent to your email."
      );
      if (switchToOtpScreen) {
        setOfferExistingVerify(false);
        setStep("otp");
      }
    } catch (err) {
      if (err.data?.retryAfterSeconds) {
        setResendCooldown(Number(err.data.retryAfterSeconds));
      }
      setError(err.message || "Unable to resend verification OTP.");
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthLayout
      portalBadge="Patient Portal"
      title={step === "otp" ? "Verify Your Email" : "Create Patient Account"}
      subtitle={
        step === "otp"
          ? `Enter the 6-digit verification code sent to ${pendingEmail}`
          : "Register and verify your email to access CareSync appointments and records."
      }
      onBack={onGoToPortal}
      footer={
        <span>
          Already have an account?{" "}
          <button type="button" onClick={onGoToLogin}>
            Sign in
          </button>
        </span>
      }
    >
      {step === "otp" ? (
        <form className="cs-form" onSubmit={handleVerifyOtp}>
          <AlertBox
            tone="info"
            title="5-Minute Verification Window"
            message={`A 6-digit code was emailed to ${pendingEmail}. Enter it below to activate your account.`}
          />

          {infoMessage && (
            <AlertBox
              tone="success"
              message={infoMessage}
              onDismiss={() => setInfoMessage("")}
            />
          )}

          {error && (
            <AlertBox
              tone="danger"
              message={error}
              onDismiss={() => setError("")}
            />
          )}

          <div className="cs-field">
            <label htmlFor="verify-otp-code">Verification Code (OTP) *</label>
            <input
              id="verify-otp-code"
              className="cs-input"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="Enter 6-digit OTP"
              value={otp}
              onChange={(event) =>
                setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))
              }
              required
            />
          </div>

          <button
            type="submit"
            className="cs-btn cs-btn--primary cs-btn--full"
            disabled={loading}
          >
            {loading ? "Verifying OTP..." : "Verify Email & Activate Account"}
          </button>

          <div
            className="cs-form-actions"
            style={{ justifyContent: "space-between", marginTop: 12 }}
          >
            <button
              type="button"
              className="cs-btn cs-btn--secondary cs-btn--sm"
              disabled={resending || resendCooldown > 0}
              onClick={() => handleResendOtp(false)}
            >
              {resending
                ? "Sending..."
                : resendCooldown > 0
                ? `Resend OTP (${resendCooldown}s)`
                : "Resend OTP"}
            </button>

            <button
              type="button"
              className="cs-btn cs-btn--soft cs-btn--sm"
              onClick={() => {
                setStep("register");
                setError("");
                setInfoMessage("");
              }}
            >
              Edit Email
            </button>
          </div>
        </form>
      ) : (
        <form className="cs-form" onSubmit={handleRegister}>
          <div className="cs-form-grid">
            <div className="cs-field cs-field--full">
              <label htmlFor="reg-fullname">Full Name *</label>
              <input
                id="reg-fullname"
                className="cs-input"
                name="fullName"
                placeholder="Full Name"
                value={form.fullName}
                onChange={handleChange}
                required
              />
            </div>

            <div className="cs-field cs-field--full">
              <label htmlFor="reg-email">Email Address *</label>
              <input
                id="reg-email"
                className="cs-input"
                name="email"
                type="email"
                placeholder="Email Address"
                value={form.email}
                onChange={handleChange}
                required
              />
            </div>

            <div className="cs-field cs-field--full">
              <label htmlFor="reg-password">Password *</label>
              <input
                id="reg-password"
                className="cs-input"
                name="password"
                type="password"
                placeholder="Password (minimum 6 characters)"
                value={form.password}
                onChange={handleChange}
                minLength={6}
                required
              />
            </div>

            <div className="cs-field">
              <label htmlFor="reg-phone">Phone Number</label>
              <input
                id="reg-phone"
                className="cs-input"
                name="phone"
                placeholder="Phone Number"
                value={form.phone}
                onChange={handleChange}
              />
            </div>

            <div className="cs-field">
              <label htmlFor="reg-age">Age</label>
              <input
                id="reg-age"
                className="cs-input"
                name="age"
                type="number"
                min="0"
                placeholder="Age"
                value={form.age}
                onChange={handleChange}
              />
            </div>

            <div className="cs-field">
              <label htmlFor="reg-gender">Gender</label>
              <select
                id="reg-gender"
                className="cs-select"
                name="gender"
                value={form.gender}
                onChange={handleChange}
              >
                <option value="">Select Gender</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div className="cs-field">
              <label htmlFor="reg-blood">Blood Group</label>
              <input
                id="reg-blood"
                className="cs-input"
                name="bloodGroup"
                placeholder="e.g. O+"
                value={form.bloodGroup}
                onChange={handleChange}
              />
            </div>

            <div className="cs-field cs-field--full">
              <label htmlFor="reg-address">Address</label>
              <input
                id="reg-address"
                className="cs-input"
                name="address"
                placeholder="Address"
                value={form.address}
                onChange={handleChange}
              />
            </div>
          </div>

          {error && <AlertBox tone="danger" message={error} />}

          {offerExistingVerify && (
            <button
              type="button"
              className="cs-btn cs-btn--soft cs-btn--full"
              style={{ marginBottom: 10 }}
              disabled={resending}
              onClick={() => handleResendOtp(true)}
            >
              {resending ? "Sending OTP..." : "Resend OTP & Verify Email"}
            </button>
          )}

          <button
            type="submit"
            className="cs-btn cs-btn--primary cs-btn--full"
            disabled={loading}
          >
            {loading ? "Sending Verification OTP..." : "Create Account & Send OTP"}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}

export default PatientRegister;
