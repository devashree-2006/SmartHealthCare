import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import PageHeader from "../../components/PageHeader";
import AlertBox from "../../components/AlertBox";
import ConfirmModal from "../../components/ConfirmModal";
import { CalendarIcon, ClockIcon, StethoscopeIcon } from "../../components/Icons";
import { apiRequest } from "../../services/api";
import { getAppointmentAvailability } from "../../services/careSyncApi";

function getIstToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

function format12h(hhmm) {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return hhmm || "";
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${String(h12).padStart(2, "0")}:${mStr} ${period}`;
}

function SlotGrid({
  slots,
  selectedTime,
  onSelectTime,
  loading,
  isWorkingDay,
  isPastDate,
  availability,
  emptyHint,
}) {
  if (loading) {
    return (
      <p className="cs-muted" style={{ fontSize: 13, margin: "6px 0" }}>
        Checking live 30-minute availability (Asia/Kolkata)...
      </p>
    );
  }
  if (isPastDate) {
    return (
      <AlertBox
        tone="warning"
        message="Selected date is in the past. Choose today or a future date."
      />
    );
  }
  if (isWorkingDay === false) {
    return (
      <AlertBox
        tone="info"
        message="This doctor does not hold clinic on the selected weekday. Please choose another date."
      />
    );
  }
  if (!slots || slots.length === 0) {
    return (
      <p className="cs-muted" style={{ fontSize: 13, margin: "6px 0" }}>
        {emptyHint || "Select a doctor and date to view available 30-minute slots."}
      </p>
    );
  }

  return (
    <div>
      {availability?.startTime && availability?.endTime && (
        <p className="cs-muted" style={{ fontSize: 12, margin: "0 0 8px 0" }}>
          Clinic hours: {format12h(availability.startTime)} –{" "}
          {format12h(availability.endTime)} IST · Fixed 30-minute slots
        </p>
      )}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(175px, 1fr))",
          gap: 8,
        }}
      >
        {slots.map((slot) => {
          const isSelected = selectedTime === slot.startTime && slot.available;
          const statusNote =
            slot.status === "booked"
              ? "Booked"
              : slot.status === "past"
              ? "Passed"
              : "Available";

          return (
            <button
              key={slot.startTime}
              type="button"
              disabled={!slot.available}
              onClick={() => onSelectTime(slot.startTime)}
              aria-pressed={isSelected}
              className={`cs-btn cs-btn--sm ${
                isSelected
                  ? "cs-btn--primary"
                  : slot.available
                  ? "cs-btn--secondary"
                  : "cs-btn--soft"
              }`}
              style={{
                justifyContent: "space-between",
                opacity: slot.available ? 1 : 0.52,
                cursor: slot.available ? "pointer" : "not-allowed",
                textAlign: "left",
              }}
            >
              <span>{slot.label}</span>
              <small style={{ fontSize: 10, fontWeight: 700, marginLeft: 6 }}>
                {statusNote}
              </small>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Appointments() {
  const { t } = useTranslation();
  const [doctors, setDoctors] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [doctorId, setDoctorId] = useState("");
  const [date, setDate] = useState(() => getIstToday());
  const [time, setTime] = useState("");
  const [reason, setReason] = useState("");

  const [availabilityState, setAvailabilityState] = useState({
    loading: false,
    slots: [],
    availability: null,
    isWorkingDay: true,
    isPastDate: false,
  });

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editDoctorId, setEditDoctorId] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");
  const [rescheduleAvailability, setRescheduleAvailability] = useState({
    loading: false,
    slots: [],
    availability: null,
    isWorkingDay: true,
    isPastDate: false,
  });

  const [cancelTargetId, setCancelTargetId] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const loadAvailabilityFor = useCallback(async (targetDocId, targetDate) => {
    if (!targetDocId || !targetDate) {
      setAvailabilityState({
        loading: false,
        slots: [],
        availability: null,
        isWorkingDay: true,
        isPastDate: false,
      });
      return;
    }

    setAvailabilityState((prev) => ({ ...prev, loading: true }));
    try {
      const data = await getAppointmentAvailability(targetDocId, targetDate);
      const slots = Array.isArray(data?.slots) ? data.slots : [];
      setAvailabilityState({
        loading: false,
        slots,
        availability: data?.availability || null,
        isWorkingDay: data?.isWorkingDay !== false,
        isPastDate: Boolean(data?.isPastDate),
      });
      setTime((prevSelected) => {
        const stillValid = slots.some(
          (slot) => slot.startTime === prevSelected && slot.available
        );
        if (stillValid) return prevSelected;
        const firstAvailable = slots.find((slot) => slot.available);
        return firstAvailable ? firstAvailable.startTime : "";
      });
    } catch (err) {
      setAvailabilityState({
        loading: false,
        slots: [],
        availability: null,
        isWorkingDay: true,
        isPastDate: false,
      });
      setError(err.message || "Unable to load doctor availability.");
    }
  }, []);

  const loadRescheduleAvailability = useCallback(async (targetDocId, targetDate) => {
    if (!targetDocId || !targetDate) {
      setRescheduleAvailability({
        loading: false,
        slots: [],
        availability: null,
        isWorkingDay: true,
        isPastDate: false,
      });
      return;
    }

    setRescheduleAvailability((prev) => ({ ...prev, loading: true }));
    try {
      const data = await getAppointmentAvailability(targetDocId, targetDate);
      const slots = Array.isArray(data?.slots) ? data.slots : [];
      setRescheduleAvailability({
        loading: false,
        slots,
        availability: data?.availability || null,
        isWorkingDay: data?.isWorkingDay !== false,
        isPastDate: Boolean(data?.isPastDate),
      });
      setEditTime((prevSelected) => {
        const stillValid = slots.some(
          (slot) => slot.startTime === prevSelected && slot.available
        );
        if (stillValid) return prevSelected;
        const firstAvailable = slots.find((slot) => slot.available);
        return firstAvailable ? firstAvailable.startTime : "";
      });
    } catch (err) {
      setRescheduleAvailability({
        loading: false,
        slots: [],
        availability: null,
        isWorkingDay: true,
        isPastDate: false,
      });
      setError(err.message || "Unable to load reschedule slots.");
    }
  }, []);

  const refresh = useCallback(async () => {
    const [directory, mine] = await Promise.all([
      apiRequest("/appointments/doctors"),
      apiRequest("/appointments/mine"),
    ]);
    setDoctors(directory);
    setBookings(mine);
    if (doctorId && date) {
      await loadAvailabilityFor(doctorId, date);
    }
  }, [doctorId, date, loadAvailabilityFor]);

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

  const handleDoctorChange = (nextDoctorId) => {
    setDoctorId(nextDoctorId);
    setTime("");
    loadAvailabilityFor(nextDoctorId, date);
  };

  const handleDateChange = (nextDate) => {
    setDate(nextDate);
    setTime("");
    loadAvailabilityFor(doctorId, nextDate);
  };

  const handleOpenReschedule = (booking) => {
    const docRef =
      typeof booking.doctorId === "object"
        ? booking.doctorId?._id
        : booking.doctorId;
    const nextDocId = docRef || "";
    setEditingId(booking._id);
    setEditDoctorId(nextDocId);
    setEditDate(booking.appointmentDate);
    setEditTime(booking.appointmentTime);
    loadRescheduleAvailability(nextDocId, booking.appointmentDate);
  };

  const handleEditDateChange = (nextDate) => {
    setEditDate(nextDate);
    setEditTime("");
    loadRescheduleAvailability(editDoctorId, nextDate);
  };

  const selectedDoctorObj = useMemo(
    () => doctors.find((d) => d._id === doctorId) || null,
    [doctors, doctorId]
  );

  const handleBooking = async (event) => {
    event.preventDefault();
    setMessage("");
    setError("");
    if (date < getIstToday()) {
      setError("Choose today or a future date in hospital timezone (Asia/Kolkata).");
      return;
    }
    if (!time) {
      setError("Please select an available 30-minute time slot.");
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
      setMessage(
        `${result.message} (${result.appointment?.slotLabel || time} IST)`
      );
      setReason("");
      setTime("");
      await refresh();
    } catch (requestError) {
      if (requestError.status === 409) {
        setError(
          `${requestError.message} Available slots have been refreshed below.`
        );
        await loadAvailabilityFor(doctorId, date);
      } else {
        setError(requestError.message);
      }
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
      const res = await apiRequest(`/appointments/${cancelTargetId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "Cancelled" }),
      });
      setCancelTargetId(null);
      setMessage(res.message || "Appointment cancelled and time slot released.");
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
    if (!editTime) {
      setError("Please select an available 30-minute slot to reschedule.");
      return;
    }
    try {
      await apiRequest(`/appointments/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          appointmentDate: editDate,
          appointmentTime: editTime,
        }),
      });
      setEditingId(null);
      setMessage("Appointment rescheduled cleanly.");
      await refresh();
    } catch (requestError) {
      if (requestError.status === 409) {
        setError(
          `${requestError.message} Reschedule slots have been refreshed.`
        );
        await loadRescheduleAvailability(editDoctorId, editDate);
      } else {
        setError(requestError.message);
      }
    }
  };

  const activeBookings = bookings.filter((item) => item.status !== "Cancelled");
  const statusLabel = {
    Waiting: "Pending confirmation",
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
        subtitle="Book fixed 30-minute consultation slots (Asia/Kolkata IST) and track confirmation."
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
              <h2>Book 30-Minute Appointment</h2>
              <p>Select a doctor and date to view real-time available 30-minute slots.</p>
            </div>
            <span className="cs-badge cs-badge--info">
              <ClockIcon size={13} />
              <span>30 min · IST</span>
            </span>
          </div>

          <form className="cs-form" onSubmit={handleBooking}>
            <div className="cs-form-grid">
              <div className="cs-field">
                <label htmlFor="appt-doctor">Doctor</label>
                <select
                  id="appt-doctor"
                  className="cs-select"
                  value={doctorId}
                  onChange={(event) => handleDoctorChange(event.target.value)}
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

              <div className="cs-field">
                <label htmlFor="appt-date">Date (Asia/Kolkata)</label>
                <input
                  id="appt-date"
                  className="cs-input"
                  type="date"
                  min={getIstToday()}
                  value={date}
                  onChange={(event) => handleDateChange(event.target.value)}
                  required
                />
              </div>
            </div>

            {selectedDoctorObj && (
              <div className="cs-field">
                <label>Available 30-Minute Time Slots *</label>
                <SlotGrid
                  slots={availabilityState.slots}
                  selectedTime={time}
                  onSelectTime={setTime}
                  loading={availabilityState.loading}
                  isWorkingDay={availabilityState.isWorkingDay}
                  isPastDate={availabilityState.isPastDate}
                  availability={availabilityState.availability}
                  emptyHint="No open 30-minute slots remain for this date."
                />
              </div>
            )}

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
                disabled={saving || doctors.length === 0 || !time}
              >
                {saving
                  ? "Booking slot..."
                  : time
                  ? `Book ${
                      availabilityState.slots.find((s) => s.startTime === time)
                        ?.label || time
                    }`
                  : "Select an Available Slot"}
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
                      {booking.appointmentDate} ·{" "}
                      {booking.slotLabel || booking.appointmentTime} (IST) · Reason:{" "}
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
                        <div className="cs-field">
                          <label>New date (IST)</label>
                          <input
                            className="cs-input"
                            type="date"
                            min={getIstToday()}
                            value={editDate}
                            onChange={(event) => handleEditDateChange(event.target.value)}
                            required
                          />
                        </div>

                        <div className="cs-field">
                          <label>Select new 30-minute slot</label>
                          <SlotGrid
                            slots={rescheduleAvailability.slots}
                            selectedTime={editTime}
                            onSelectTime={setEditTime}
                            loading={rescheduleAvailability.loading}
                            isWorkingDay={rescheduleAvailability.isWorkingDay}
                            isPastDate={rescheduleAvailability.isPastDate}
                            availability={rescheduleAvailability.availability}
                            emptyHint="No available 30-minute slots on this date."
                          />
                        </div>

                        <div className="cs-form-actions">
                          <button
                            type="button"
                            className="cs-btn cs-btn--primary cs-btn--sm"
                            disabled={!editTime}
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
                          onClick={() => handleOpenReschedule(booking)}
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
        message="Cancel this appointment? Its 30-minute time slot will be released immediately."
        confirmLabel="Cancel Appointment"
        cancelLabel="Keep Appointment"
        loading={cancelling}
      />
    </div>
  );
}

export default Appointments;
