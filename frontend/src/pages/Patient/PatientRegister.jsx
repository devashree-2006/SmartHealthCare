import { useState } from "react";
import AuthLayout from "../../components/AuthLayout";
import AlertBox from "../../components/AlertBox";
import { apiRequest } from "../../services/api";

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

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleChange = (event) => {
    setForm({ ...form, [event.target.name]: event.target.value });
  };

  const handleRegister = async (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const data = await apiRequest("/patients/register", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          age: form.age ? Number(form.age) : undefined,
        }),
      });

      onRegister(data.patient);
    } catch (err) {
      setError(err.message || "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      portalBadge="Patient Portal"
      title="Create Patient Account"
      subtitle="Register once to access CareSync appointments, records, and support."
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

        <button
          type="submit"
          className="cs-btn cs-btn--primary cs-btn--full"
          disabled={loading}
        >
          {loading ? "Creating Account..." : "Create Patient Account"}
        </button>
      </form>
    </AuthLayout>
  );
}

export default PatientRegister;
