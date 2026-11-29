import { useState } from "react";
import AuthLayout from "../../components/AuthLayout";
import AlertBox from "../../components/AlertBox";
import { apiRequest } from "../../services/api";

export default function DoctorAccess({ onLogin, onBack }) {
  const [registering, setRegistering] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    specialization: "",
    phone: "",
    qualification: "",
    experience: "",
    hospital: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const update = (event) =>
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const result = await apiRequest(
        registering ? "/doctors/register" : "/doctors/login",
        {
          method: "POST",
          body: JSON.stringify({
            ...form,
            experience: form.experience === "" ? 0 : Number(form.experience),
          }),
        }
      );
      onLogin(result.doctor);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      portalBadge="Doctor Portal"
      title={registering ? "Create Doctor Account" : "Doctor Sign In"}
      subtitle={
        registering
          ? "Create a doctor account to manage patient appointments and clinical handovers."
          : "Sign in to your CareSync clinical workspace."
      }
      onBack={onBack}
      highlightTitle="Clinical Consultation Workspace"
      highlightText="Review patient requests, consultation schedules, and shift handover summaries."
      footer={
        <span>
          {registering ? "Already registered? " : "New doctor? "}
          <button
            type="button"
            onClick={() => {
              setRegistering((value) => !value);
              setError("");
            }}
          >
            {registering ? "Sign in" : "Create an account"}
          </button>
        </span>
      }
    >
      <form className="cs-form" onSubmit={submit}>
        {registering && (
          <div className="cs-form-grid">
            <div className="cs-field cs-field--full">
              <label htmlFor="doc-name">Full Name *</label>
              <input
                id="doc-name"
                className="cs-input"
                name="name"
                placeholder="Dr. Full Name"
                value={form.name}
                onChange={update}
                required
              />
            </div>

            <div className="cs-field">
              <label htmlFor="doc-spec">Specialization *</label>
              <input
                id="doc-spec"
                className="cs-input"
                name="specialization"
                placeholder="e.g. Cardiology"
                value={form.specialization}
                onChange={update}
                required
              />
            </div>

            <div className="cs-field">
              <label htmlFor="doc-phone">Phone Number</label>
              <input
                id="doc-phone"
                className="cs-input"
                name="phone"
                placeholder="Phone number"
                value={form.phone}
                onChange={update}
              />
            </div>

            <div className="cs-field">
              <label htmlFor="doc-qual">Qualification</label>
              <input
                id="doc-qual"
                className="cs-input"
                name="qualification"
                placeholder="e.g. MBBS, MD"
                value={form.qualification}
                onChange={update}
              />
            </div>

            <div className="cs-field">
              <label htmlFor="doc-exp">Experience (Years)</label>
              <input
                id="doc-exp"
                className="cs-input"
                name="experience"
                type="number"
                min="0"
                placeholder="Years"
                value={form.experience}
                onChange={update}
              />
            </div>

            <div className="cs-field cs-field--full">
              <label htmlFor="doc-hosp">Hospital</label>
              <input
                id="doc-hosp"
                className="cs-input"
                name="hospital"
                placeholder="Hospital name"
                value={form.hospital}
                onChange={update}
              />
            </div>
          </div>
        )}

        <div className="cs-field">
          <label htmlFor="doc-email">Email Address</label>
          <input
            id="doc-email"
            className="cs-input"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="doctor@caresync.com"
            value={form.email}
            onChange={update}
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
              minLength={registering ? 8 : undefined}
              placeholder={
                registering ? "Password (minimum 8 characters)" : "Enter password"
              }
              value={form.password}
              onChange={update}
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
          {loading
            ? "Please wait..."
            : registering
            ? "Create Doctor Account"
            : "Sign in to Doctor Portal"}
        </button>
      </form>
    </AuthLayout>
  );
}
