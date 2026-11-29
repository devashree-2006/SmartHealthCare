import { useCallback, useEffect, useState } from "react";
import PageHeader from "../../components/PageHeader";
import AlertBox from "../../components/AlertBox";
import { RefreshIcon, ShieldIcon, UserIcon } from "../../components/Icons";
import {
  getPatientProfile,
  updatePatientProfile,
} from "../../services/careSyncApi";

const emptyProfile = {
  patientCode: "",
  fullName: "",
  email: "",
  phone: "",
  age: "",
  dateOfBirth: "",
  gender: "",
  bloodGroup: "",
  address: "",
  medicalHistory: "",
  emergencyContact: {
    name: "",
    phone: "",
    relationship: "",
  },
};

export default function PatientProfile({ onProfileUpdated }) {
  const [form, setForm] = useState(emptyProfile);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getPatientProfile();
      setForm({
        patientCode: data.patientCode || "",
        fullName: data.fullName || "",
        email: data.email || "",
        phone: data.phone || "",
        age: data.age !== undefined && data.age !== null ? String(data.age) : "",
        dateOfBirth: data.dateOfBirth || "",
        gender: data.gender || "",
        bloodGroup: data.bloodGroup || "",
        address: data.address || "",
        medicalHistory: data.medicalHistory || "",
        emergencyContact: {
          name: data.emergencyContact?.name || "",
          phone: data.emergencyContact?.phone || "",
          relationship: data.emergencyContact?.relationship || "",
        },
      });
    } catch (err) {
      setError(err.message || "Unable to load patient profile.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    getPatientProfile()
      .then((data) => {
        if (cancelled) return;
        setForm({
          patientCode: data.patientCode || "",
          fullName: data.fullName || "",
          email: data.email || "",
          phone: data.phone || "",
          age:
            data.age !== undefined && data.age !== null ? String(data.age) : "",
          dateOfBirth: data.dateOfBirth || "",
          gender: data.gender || "",
          bloodGroup: data.bloodGroup || "",
          address: data.address || "",
          medicalHistory: data.medicalHistory || "",
          emergencyContact: {
            name: data.emergencyContact?.name || "",
            phone: data.emergencyContact?.phone || "",
            relationship: data.emergencyContact?.relationship || "",
          },
        });
        setError("");
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || "Unable to load patient profile.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const updateField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const updateEmergencyField = (field, value) => {
    setForm((prev) => ({
      ...prev,
      emergencyContact: {
        ...prev.emergencyContact,
        [field]: value,
      },
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setStatusMessage("");

    if (!form.fullName.trim()) {
      setError("Full name is required.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        dateOfBirth: form.dateOfBirth.trim(),
        gender: form.gender,
        bloodGroup: form.bloodGroup.trim(),
        address: form.address.trim(),
        medicalHistory: form.medicalHistory.trim(),
        emergencyContact: {
          name: form.emergencyContact.name.trim(),
          phone: form.emergencyContact.phone.trim(),
          relationship: form.emergencyContact.relationship.trim(),
        },
      };
      if (form.age !== "") {
        payload.age = Number(form.age);
      }

      const result = await updatePatientProfile(payload);
      setStatusMessage(result.message || "Profile saved successfully.");
      if (result.patient) {
        onProfileUpdated?.(result.patient);
      }
    } catch (err) {
      setError(err.message || "Unable to update patient profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="cs-stack">
      <PageHeader
        eyebrow="PATIENT PORTAL · ACCOUNT"
        title="My Profile"
        subtitle="Review and update your personal details, medical background, and emergency contact."
        actions={
          <button
            type="button"
            className="cs-btn cs-btn--secondary"
            onClick={loadProfile}
            disabled={loading}
          >
            <RefreshIcon size={16} />
            <span>{loading ? "Loading..." : "Reload Profile"}</span>
          </button>
        }
      />

      {error && (
        <AlertBox
          tone="danger"
          message={error}
          onDismiss={() => setError("")}
          actionLabel={loading ? undefined : "Retry"}
          onAction={loading ? undefined : loadProfile}
        />
      )}

      {statusMessage && (
        <AlertBox
          tone="success"
          message={statusMessage}
          onDismiss={() => setStatusMessage("")}
        />
      )}

      {loading ? (
        <section className="cs-panel">
          <p className="cs-muted">Loading your patient profile from CareSync...</p>
        </section>
      ) : (
        <div className="cs-grid-split">
          <section className="cs-panel">
            <div className="cs-panel__header">
              <div>
                <h2>Personal & Contact Details</h2>
                <p>Changes save directly to your MongoDB patient record.</p>
              </div>
              <UserIcon size={18} />
            </div>

            <form className="cs-form" onSubmit={handleSubmit}>
              <div className="cs-form-grid">
                <div className="cs-field">
                  <label htmlFor="prof-fullname">Full Name *</label>
                  <input
                    id="prof-fullname"
                    className="cs-input"
                    value={form.fullName}
                    onChange={(e) => updateField("fullName", e.target.value)}
                    required
                  />
                </div>

                <div className="cs-field">
                  <label htmlFor="prof-email">Email Address</label>
                  <input
                    id="prof-email"
                    className="cs-input"
                    value={form.email}
                    disabled
                    readOnly
                  />
                </div>

                <div className="cs-field">
                  <label htmlFor="prof-phone">Phone Number</label>
                  <input
                    id="prof-phone"
                    className="cs-input"
                    value={form.phone}
                    onChange={(e) => updateField("phone", e.target.value)}
                    placeholder="+91 98765 43210"
                  />
                </div>

                <div className="cs-field">
                  <label htmlFor="prof-age">Age</label>
                  <input
                    id="prof-age"
                    type="number"
                    min="0"
                    max="130"
                    className="cs-input"
                    value={form.age}
                    onChange={(e) => updateField("age", e.target.value)}
                  />
                </div>

                <div className="cs-field">
                  <label htmlFor="prof-dob">Date of Birth</label>
                  <input
                    id="prof-dob"
                    type="date"
                    className="cs-input"
                    value={form.dateOfBirth}
                    onChange={(e) => updateField("dateOfBirth", e.target.value)}
                  />
                </div>

                <div className="cs-field">
                  <label htmlFor="prof-gender">Gender</label>
                  <select
                    id="prof-gender"
                    className="cs-select"
                    value={form.gender}
                    onChange={(e) => updateField("gender", e.target.value)}
                  >
                    <option value="">Select gender</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div className="cs-field">
                  <label htmlFor="prof-blood">Blood Group</label>
                  <select
                    id="prof-blood"
                    className="cs-select"
                    value={form.bloodGroup}
                    onChange={(e) => updateField("bloodGroup", e.target.value)}
                  >
                    <option value="">Select blood group</option>
                    {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="cs-field">
                  <label htmlFor="prof-address">Address</label>
                  <input
                    id="prof-address"
                    className="cs-input"
                    value={form.address}
                    onChange={(e) => updateField("address", e.target.value)}
                    placeholder="Residential address"
                  />
                </div>

                <div className="cs-field cs-field--full">
                  <label htmlFor="prof-history">Known Allergies / Medical History</label>
                  <textarea
                    id="prof-history"
                    rows={3}
                    className="cs-textarea"
                    value={form.medicalHistory}
                    onChange={(e) => updateField("medicalHistory", e.target.value)}
                    placeholder="Allergies, chronic conditions, or regular medications..."
                  />
                </div>

                <div className="cs-field">
                  <label htmlFor="ec-name">Emergency Contact Name</label>
                  <input
                    id="ec-name"
                    className="cs-input"
                    value={form.emergencyContact.name}
                    onChange={(e) => updateEmergencyField("name", e.target.value)}
                  />
                </div>

                <div className="cs-field">
                  <label htmlFor="ec-phone">Emergency Contact Phone</label>
                  <input
                    id="ec-phone"
                    className="cs-input"
                    value={form.emergencyContact.phone}
                    onChange={(e) => updateEmergencyField("phone", e.target.value)}
                  />
                </div>

                <div className="cs-field">
                  <label htmlFor="ec-rel">Relationship</label>
                  <input
                    id="ec-rel"
                    className="cs-input"
                    value={form.emergencyContact.relationship}
                    onChange={(e) => updateEmergencyField("relationship", e.target.value)}
                    placeholder="e.g. Spouse, Parent, Sibling"
                  />
                </div>
              </div>

              <div className="cs-form-actions">
                <button
                  type="submit"
                  className="cs-btn cs-btn--primary"
                  disabled={saving}
                >
                  {saving ? "Saving Changes..." : "Save Profile Changes"}
                </button>
              </div>
            </form>
          </section>

          <aside className="cs-panel">
            <div className="cs-panel__header">
              <div>
                <h2>Patient Summary</h2>
                <p>Account verification details</p>
              </div>
              <ShieldIcon size={18} />
            </div>

            <div className="cs-detail-list">
              <div>
                <span>Patient Code</span>
                <strong>{form.patientCode || "Assigned"}</strong>
              </div>
              <div>
                <span>Full Name</span>
                <strong>{form.fullName || "—"}</strong>
              </div>
              <div>
                <span>Email</span>
                <strong>{form.email || "—"}</strong>
              </div>
              <div>
                <span>Blood Group</span>
                <strong>{form.bloodGroup || "Not specified"}</strong>
              </div>
              <div>
                <span>Emergency Contact</span>
                <strong>
                  {form.emergencyContact.name
                    ? `${form.emergencyContact.name} (${form.emergencyContact.phone || "No phone"})`
                    : "Not specified"}
                </strong>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
