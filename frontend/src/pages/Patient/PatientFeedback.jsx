import { useCallback, useEffect, useState } from "react";
import PageHeader from "../../components/PageHeader";
import AlertBox from "../../components/AlertBox";
import { MessageSquareIcon, RefreshIcon } from "../../components/Icons";
import { createFeedback, getFeedback } from "../../services/careSyncApi";

const FEEDBACK_CATEGORIES = [
  "Overall Experience",
  "Doctor",
  "Nursing Staff",
  "Hospital Facilities",
  "Appointment Service",
  "Other",
];

export default function PatientFeedback() {
  const [category, setCategory] = useState("Overall Experience");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadFeedback = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const items = await getFeedback();
      setSubmissions(Array.isArray(items) ? items : []);
    } catch (err) {
      setError(err.message || "Unable to load your feedback history.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    getFeedback()
      .then((items) => {
        if (!cancelled) {
          setSubmissions(Array.isArray(items) ? items : []);
          setError("");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || "Unable to load your feedback history.");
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

    if (!comment.trim()) {
      setError("Please share details in your feedback comment.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createFeedback({
        category,
        rating: Number(rating),
        comment: comment.trim(),
      });
      setSubmissions((prev) => [created, ...prev]);
      setComment("");
      setRating(5);
      setSuccess("Thank you! Your feedback has been submitted to CareSync.");
    } catch (err) {
      setError(err.message || "Unable to submit feedback.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="cs-stack">
      <PageHeader
        eyebrow="PATIENT PORTAL · EXPERIENCE"
        title="Patient Feedback"
        subtitle="Share comments on consultations, care teams, and facilities directly with hospital quality staff."
        actions={
          <button
            type="button"
            className="cs-btn cs-btn--secondary"
            onClick={loadFeedback}
            disabled={loading}
          >
            <RefreshIcon size={16} />
            <span>{loading ? "Refreshing..." : "Refresh"}</span>
          </button>
        }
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
              <h2>Submit Feedback</h2>
              <p>Saved directly to your CareSync patient feedback record.</p>
            </div>
            <MessageSquareIcon size={18} />
          </div>

          <form className="cs-form" onSubmit={handleSubmit}>
            <div className="cs-field">
              <label htmlFor="fb-category">Category</label>
              <select
                id="fb-category"
                className="cs-select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {FEEDBACK_CATEGORIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <div className="cs-field">
              <label>Overall Rating ({rating} / 5)</label>
              <div className="cs-filter-pills">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={`cs-filter-pill ${rating === value ? "is-active" : ""}`}
                    onClick={() => setRating(value)}
                  >
                    {value} {value === 1 ? "Star" : "Stars"}
                  </button>
                ))}
              </div>
            </div>

            <div className="cs-field">
              <label htmlFor="fb-comment">Comments *</label>
              <textarea
                id="fb-comment"
                rows={4}
                maxLength={1000}
                className="cs-textarea"
                placeholder="Tell us about your visit, staff assistance, or suggestions..."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                required
              />
            </div>

            <div className="cs-form-actions">
              <button
                type="submit"
                className="cs-btn cs-btn--primary"
                disabled={submitting}
              >
                {submitting ? "Submitting..." : "Submit Feedback"}
              </button>
            </div>
          </form>
        </section>

        <section className="cs-panel">
          <div className="cs-panel__header">
            <div>
              <h2>Previous Feedback ({submissions.length})</h2>
              <p>Track review responses from the CareSync team.</p>
            </div>
          </div>

          {loading ? (
            <p className="cs-muted">Loading submitted feedback...</p>
          ) : submissions.length === 0 ? (
            <div className="cs-empty-state">
              <strong>No feedback submitted yet</strong>
              <p>Your submitted reviews and hospital follow-up notes will appear here.</p>
            </div>
          ) : (
            <div className="cs-stack">
              {submissions.map((item) => (
                <article key={item._id} className="cs-list-card">
                  <div className="cs-list-card__top">
                    <div>
                      <strong>
                        {item.category} · {item.rating}/5
                      </strong>
                      <p className="cs-muted">
                        {new Date(item.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <span
                      className={`cs-badge ${
                        item.status === "Reviewed"
                          ? "cs-badge--success"
                          : "cs-badge--warning"
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <p>{item.comment}</p>
                  {item.adminNotes && (
                    <p className="cs-muted" style={{ marginTop: 6 }}>
                      <strong>Hospital Response:</strong> {item.adminNotes}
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
