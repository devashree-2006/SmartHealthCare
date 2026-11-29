import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import PageHeader from "../../components/PageHeader";
import AlertBox from "../../components/AlertBox";
import ConfirmModal from "../../components/ConfirmModal";
import { CalendarIcon, StethoscopeIcon } from "../../components/Icons";
import { apiRequest } from "../../services/api";

function localDate() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
}

function Appointments() {
  const { t } = useTranslation();
  const [doctors, setDoctors] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [doctorId, setDoctorId] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("10:00");
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("10:00");
  const [cancelTargetId, setCancelTargetId] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const refresh = async () => {
    const [directory, mine] = await Promise.all([
      apiRequest("/appointments/doctors"),
      apiRequest("/appointments/mine"),
    ]);
    setDoctors(directory);
    setBookings(mine);
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest("/appointments/doctors"),
      apiRequest("/appointments/mine"),
    ])
      .then(([directory, mine]) => {
        if (active) {
          setDoctors(directory);
          setBookings(mine);
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleBooking = async (event) => {
    event.preventDefault();
    setMessage("");
    setError("");
    if (date < localDate()) {
      setError("Choose a future date.");
      return;
    }
    setSaving(true);
    try {
      const result = await apiRequest("/appointments", {
        method: "POST",
        body: JSON.stringify({
          doctorId,
          appointmentDate: date,
          appointmentTime: time,
          reason,
        }),
      });
      setMessage(result.message);
      setDate("");
      setReason("");
      await refresh();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const cancel = (id) => {
    setCancelTargetId(id);
  };

  const confirmCancel = async () => {
    if (!cancelTargetId) return;
    setCancelling(true);
    setError("");
    try {
      await apiRequest(`/appointments/${cancelTargetId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "Cancelled" }),
      });
      setCancelTargetId(null);
      setMessage("Appointment cancelled.");
      await refresh();
    } catch (requestError) {
      setCancelTargetId(null);
      setError(requestError.message);
    } finally {
      setCancelling(false);
    }
  };

  const reschedule = async (id) => {
    setError("");
    try {
      await apiRequest(`/appointments/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          appointmentDate: editDate,
          appointmentTime: editTime,
        }),
      });
      setEditingId(null);
      setMessage("Appointment request rescheduled.");
      await refresh();
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const activeBookings = bookings.filter((item) => item.status !== "Cancelled");
  const statusLabel = {
    Waiting: "Awaiting doctor response",
    Confirmed: "Confirmed",
    Rejected: "Declined",
    Completed: "Completed",
    Cancelled: "Cancelled",
  };

  const statusTone = {
    Waiting: "cs-badge--warning",
    Confirmed: "cs-badge--success",
    Rejected: "cs-badge--danger",
    Completed: "cs-badge--info",
    Cancelled: "cs-badge--neutral",
  };

  return (
    <div>
      <PageHeader
        eyebrow={t("patientServices")}
        title={t("appointments")}
        subtitle="Request a visit and follow your doctor's response here."
      />

      {message && (
        <AlertBox
          tone="success"
          message={message}
          onDismiss={() => setMessage("")}
        />
      )}
      {error && (
        <AlertBox
          tone="danger"
          message={error}
          onDismiss={() => setError("")}
        />
      )}

      <div className="cs-grid-split">
        <section className="cs-panel" id="booking-form">
          <div className="cs-panel__header">
            <div>
              <h2>Request an appointment</h2>
              <p>Your doctor will confirm or decline the request.</p>
            </div>
          </div>

          <form className="cs-form" onSubmit={handleBooking}>
            <div className="cs-field">
              <label htmlFor="appt-doctor">Doctor</label>
              <select
                id="appt-doctor"
                className="cs-select"
                value={doctorId}
                onChange={(event) => setDoctorId(event.target.value)}
                required
              >
                <option value="">Choose a doctor</option>
                {doctors.map((doctor) => (
                  <option key={doctor._id} value={doctor._id}>
                    {doctor.name} — {doctor.specialization}
                  </option>
                ))}
              </select>
            </div>

            <div className="cs-form-grid">
              <div className="cs-field">
                <label htmlFor="appt-date">Date</label>
                <input
                  id="appt-date"
                  className="cs-input"
                  type="date"
                  min={localDate()}
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                  required
                />
              </div>

              <div className="cs-field">
                <label htmlFor="appt-time">Preferred time</label>
                <select
                  id="appt-time"
                  className="cs-select"
                  value={time}
                  onChange={(event) => setTime(event.target.value)}
                >
                  <option value="10:00">10:00 AM</option>
                  <option value="11:30">11:30 AM</option>
                  <option value="14:00">02:00 PM</option>
                  <option value="15:30">03:30 PM</option>
                </select>
              </div>
            </div>

            <div className="cs-field">
              <label htmlFor="appt-reason">Reason for visit</label>
              <textarea
                id="appt-reason"
                className="cs-textarea"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Briefly describe what you need help with"
                rows="3"
              />
            </div>

            <div>
              <button
                type="submit"
                className="cs-btn cs-btn--primary"
                disabled={saving || doctors.length === 0}
              >
                {saving ? "Sending request..." : "Send appointment request"}
              </button>
            </div>
          </form>

          {doctors.length === 0 && !loading && (
            <p className="cs-demo-note">No doctor accounts are available yet.</p>
          )}
        </section>

        <section className="cs-panel">
          <div className="cs-panel__header">
            <div>
              <h2>My appointments</h2>
              <p>{activeBookings.length} active requests or visits</p>
            </div>
            <span className="cs-badge cs-badge--primary">
              {bookings.length} total
            </span>
          </div>

          {loading ? (
            <div className="cs-empty-state">
              <p>Loading appointments...</p>
            </div>
          ) : bookings.length === 0 ? (
            <div className="cs-empty-state">
              <div className="cs-empty-state__icon">
                <CalendarIcon size={22} />
              </div>
              <h3>No appointments yet</h3>
              <p>Your appointment requests and doctor responses will appear here.</p>
            </div>
          ) : (
            <div className="cs-stack">
              {bookings.map((booking) => (
                <article className="cs-list-card" key={booking._id}>
                  <div className="cs-avatar cs-avatar--md cs-avatar--teal">
                    <StethoscopeIcon size={18} />
                  </div>

                  <div className="cs-list-card__body">
                    <h3>{booking.doctorName}</h3>
                    <p>{booking.specialization}</p>
                    <span className="cs-list-card__meta">
                      {booking.appointmentDate} · {booking.appointmentTime} · Reason:{" "}
                      {booking.reason || "Consultation"}
                    </span>

                    <div style={{ marginTop: 8 }}>
                      <span
                        className={`cs-badge ${
                          statusTone[booking.status] || "cs-badge--neutral"
                        }`}
                      >
                        {statusLabel[booking.status] || booking.status}
                      </span>
                    </div>

                    {editingId === booking._id && (
                      <div
                        className="cs-form"
                        style={{
                          marginTop: 12,
                          padding: 12,
                          borderRadius: 10,
                          background: "var(--cs-surface-subtle)",
                          border: "1px solid var(--cs-border)",
                        }}
                      >
                        <div className="cs-form-grid">
                          <div className="cs-field">
                            <label>New date</label>
                            <input
                              className="cs-input"
                              type="date"
                              min={localDate()}
                              value={editDate}
                              onChange={(event) => setEditDate(event.target.value)}
                              required
                            />
                          </div>
                          <div className="cs-field">
                            <label>New time</label>
                            <select
                              className="cs-select"
                              value={editTime}
                              onChange={(event) => setEditTime(event.target.value)}
                            >
                              <option value="10:00">10:00 AM</option>
                              <option value="11:30">11:30 AM</option>
                              <option value="14:00">02:00 PM</option>
                              <option value="15:30">03:30 PM</option>
                            </select>
                          </div>
                        </div>
                        <div className="cs-form-actions">
                          <button
                            type="button"
                            className="cs-btn cs-btn--primary cs-btn--sm"
                            onClick={() => reschedule(booking._id)}
                          >
                            Save changes
                          </button>
                          <button
                            type="button"
                            className="cs-btn cs-btn--secondary cs-btn--sm"
                            onClick={() => setEditingId(null)}
                          >
                            Keep original
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {["Waiting", "Confirmed"].includes(booking.status) &&
                    editingId !== booking._id && (
                      <div className="cs-stack" style={{ gap: 6 }}>
                        <button
                          type="button"
                          className="cs-btn cs-btn--secondary cs-btn--sm"
                          onClick={() => {
                            setEditingId(booking._id);
                            setEditDate(booking.appointmentDate);
                            setEditTime(booking.appointmentTime);
                          }}
                        >
                          Reschedule
                        </button>
                        <button
                          type="button"
                          className="cs-btn cs-btn--danger cs-btn--sm"
                          onClick={() => cancel(booking._id)}
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      <ConfirmModal
        open={Boolean(cancelTargetId)}
        onClose={() => {
          if (!cancelling) setCancelTargetId(null);
        }}
        onConfirm={confirmCancel}
        eyebrow="APPOINTMENT REQUEST"
        title="Cancel Appointment"
        message="Cancel this appointment request? You can book another slot anytime."
        confirmLabel="Cancel Appointment"
        cancelLabel="Keep Appointment"
        loading={cancelling}
      />
    </div>
  );
}

export default Appointments;
