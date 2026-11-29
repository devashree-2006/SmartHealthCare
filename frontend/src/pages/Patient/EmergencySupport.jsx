import { useCallback, useEffect, useState } from "react";
import PageHeader from "../../components/PageHeader";
import AlertBox from "../../components/AlertBox";
import {
  AlertTriangleIcon,
  PhoneIcon,
  RefreshIcon,
} from "../../components/Icons";
import {
  createEmergencyAlert,
  getEmergencyAlerts,
} from "../../services/careSyncApi";

const EMERGENCY_TYPES = [
  "Chest Pain / Cardiac Distress",
  "Breathing Difficulty",
  "Severe Bleeding",
  "Fall or Sudden Injury",
  "Severe Allergic Reaction",
  "Other Urgent Symptom",
];

const alertBadgeClass = (status) => {
  if (status === "Resolved") return "cs-badge--success";
  if (status === "Acknowledged") return "cs-badge--info";
  return "cs-badge--danger";
};

export default function EmergencySupport() {
  const [emergencyType, setEmergencyType] = useState(EMERGENCY_TYPES[0]);
  const [location, setLocation] = useState("");
  const [details, setDetails] = useState("");
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const items = await getEmergencyAlerts();
      setAlerts(Array.isArray(items) ? items : []);
    } catch (err) {
      setError(err.message || "Unable to load emergency alert history.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    getEmergencyAlerts()
      .then((items) => {
        if (!cancelled) {
          setAlerts(Array.isArray(items) ? items : []);
          setError("");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || "Unable to load emergency alert history.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!location.trim() || !details.trim()) {
      setError("Current location and emergency details are required.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createEmergencyAlert({
        emergencyType,
        location: location.trim(),
        details: details.trim(),
      });
      setAlerts((prev) => [created, ...prev]);
      setLocation("");
      setDetails("");
      setSuccess(
        "Emergency alert dispatched to the CareSync on-duty clinical and response team."
      );
    } catch (err) {
      setError(err.message || "Unable to send emergency alert.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="cs-stack">
      <PageHeader
        eyebrow="PATIENT PORTAL · URGENT CARE"
        title="Emergency Support"
        subtitle="Dispatch an immediate alert to CareSync response staff or dial national emergency services."
        actions={
          <div className="cs-form-actions">
            <button
              type="button"
              className="cs-btn cs-btn--secondary"
              onClick={loadAlerts}
              disabled={loading}
            >
              <RefreshIcon size={16} />
              <span>{loading ? "Refreshing..." : "Refresh"}</span>
            </button>
            <a href="tel:112" className="cs-btn cs-btn--danger">
              <PhoneIcon size={16} />
              <span>Call 112 Now</span>
            </a>
          </div>
        }
      />

      <AlertBox
        tone="warning"
        title="Life-Threatening Emergency Guidance"
        message="If you are outside the hospital or experiencing unconsciousness, severe chest pain, or heavy bleeding, call 112 immediately alongside alerting CareSync staff."
      />

      {error && (
        <AlertBox tone="danger" message={error} onDismiss={() => setError("")} />
      )}
      {success && (
        <AlertBox tone="success" message={success} onDismiss={() => setSuccess("")} />
      )}

      <div className="cs-grid-2">
        <section className="cs-panel">
          <div className="cs-panel__header">
            <div>
              <h2>Send CareSync Urgent Alert</h2>
              <p>Notifies on-duty staff, doctors, and administrators in real time.</p>
            </div>
            <AlertTriangleIcon size={18} />
          </div>

          <form className="cs-form" onSubmit={handleSubmit}>
            <div className="cs-field">
              <label htmlFor="em-type">Emergency Type</label>
              <select
                id="em-type"
                className="cs-select"
                value={emergencyType}
                onChange={(e) => setEmergencyType(e.target.value)}
              >
                {EMERGENCY_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div className="cs-field">
              <label htmlFor="em-location">Current Location / Ward / Address *</label>
              <input
                id="em-location"
                className="cs-input"
                maxLength={150}
                placeholder="e.g. Ground Floor Reception, Ward B-2, or Home Address"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                required
              />
            </div>

            <div className="cs-field">
              <label htmlFor="em-details">Situation & Symptoms *</label>
              <textarea
                id="em-details"
                rows={4}
                maxLength={1000}
                className="cs-textarea"
                placeholder="Describe symptoms, consciousness, or immediate help needed..."
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                required
              />
            </div>

            <div className="cs-form-actions">
              <button
                type="submit"
                className="cs-btn cs-btn--danger"
                disabled={submitting}
              >
                {submitting ? "Dispatching Alert..." : "Dispatch Emergency Alert"}
              </button>
            </div>
          </form>
        </section>

        <section className="cs-panel">
          <div className="cs-panel__header">
            <div>
              <h2>Recent Emergency Alerts ({alerts.length})</h2>
              <p>Live triage status updates from CareSync staff.</p>
            </div>
          </div>

          {loading ? (
            <p className="cs-muted">Loading emergency alerts...</p>
          ) : alerts.length === 0 ? (
            <div className="cs-empty-state">
              <strong>No emergency alerts dispatched</strong>
              <p>Submitted alerts and response acknowledgements will appear here.</p>
            </div>
          ) : (
            <div className="cs-stack">
              {alerts.map((alert) => (
                <article key={alert._id} className="cs-list-card">
                  <div className="cs-list-card__top">
                    <div>
                      <strong>{alert.emergencyType}</strong>
                      <p className="cs-muted">
                        {alert.location} · {new Date(alert.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <span className={`cs-badge ${alertBadgeClass(alert.status)}`}>
                      {alert.status}
                    </span>
                  </div>
                  <p>{alert.details}</p>
                  {alert.handledBy && (
                    <p className="cs-muted" style={{ marginTop: 6 }}>
                      Handled by: <strong>{alert.handledBy}</strong>
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
