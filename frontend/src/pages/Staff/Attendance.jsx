import { useCallback, useState, useEffect } from "react";
import PageHeader from "../../components/PageHeader";
import StatCard from "../../components/StatCard";
import DataTable from "../../components/DataTable";
import AlertBox from "../../components/AlertBox";
import {
  CalendarIcon,
  CheckCircleIcon,
  ClockIcon,
} from "../../components/Icons";
import { apiRequest } from "../../services/api";

const SHIFT_HOURS = {
  Morning: "8:00 AM – 4:00 PM",
  Evening: "4:00 PM – 12:00 AM",
  Night: "12:00 AM – 8:00 AM",
};

function Attendance({ user }) {
  const shiftLabel = user?.shift || "Morning";
  const shiftHours = SHIFT_HOURS[shiftLabel] || "Assigned Shift Schedule";
  const today = new Date().toLocaleDateString("en-IN");

  const [attendance, setAttendance] = useState({
    status: "Not Checked In",
    checkIn: "",
    checkOut: "",
    records: [],
    todayId: null,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const { status, checkIn, checkOut, records } = attendance;

  const loadAttendance = useCallback(async () => {
    try {
      const data = await apiRequest("/staff-attendance");
      const todayRecord = data.find((record) => record.date === today);

      let currentStatus = "Not Checked In";

      if (todayRecord?.checkIn && !todayRecord?.checkOut) {
        currentStatus = "Checked In";
      } else if (todayRecord?.checkOut) {
        currentStatus = "Checked Out";
      }

      setAttendance({
        status: currentStatus,
        checkIn: todayRecord?.checkIn || "",
        checkOut: todayRecord?.checkOut || "",
        records: data,
        todayId: todayRecord?._id || null,
      });
    } catch (err) {
      setError(err.message || "Failed to load attendance");
    } finally {
      setLoading(false);
    }
  }, [today]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const data = await apiRequest("/staff-attendance");
        if (cancelled) return;
        const todayRecord = data.find((record) => record.date === today);

        let currentStatus = "Not Checked In";
        if (todayRecord?.checkIn && !todayRecord?.checkOut) {
          currentStatus = "Checked In";
        } else if (todayRecord?.checkOut) {
          currentStatus = "Checked Out";
        }

        setAttendance({
          status: currentStatus,
          checkIn: todayRecord?.checkIn || "",
          checkOut: todayRecord?.checkOut || "",
          records: data,
          todayId: todayRecord?._id || null,
        });
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Failed to load attendance");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [today]);

  const getTime = () =>
    new Date().toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
    });

  const handleCheckIn = async () => {
    if (status === "Checked In" || status === "Checked Out") return;

    try {
      setError("");
      const time = getTime();

      const record = await apiRequest("/staff-attendance", {
        method: "POST",
        body: JSON.stringify({
          date: today,
          checkIn: time,
          checkOut: "",
          status: "Present",
        }),
      });

      setAttendance((prev) => ({
        ...prev,
        status: "Checked In",
        checkIn: time,
        checkOut: "",
        todayId: record._id,
        records: [record, ...prev.records],
      }));
    } catch (err) {
      setError(err.message || "Check-in failed");
    }
  };

  const handleCheckOut = async () => {
    if (status !== "Checked In" || !attendance.todayId) return;

    try {
      setError("");
      const time = getTime();

      const updated = await apiRequest(
        `/staff-attendance/${attendance.todayId}`,
        {
          method: "PUT",
          body: JSON.stringify({ checkOut: time }),
        }
      );

      setAttendance((prev) => ({
        ...prev,
        status: "Checked Out",
        checkOut: time,
        records: prev.records.map((record) =>
          record._id === updated._id ? updated : record
        ),
      }));
    } catch (err) {
      setError(err.message || "Check-out failed");
    }
  };

  const columns = [
    { key: "date", label: "Date" },
    {
      key: "checkIn",
      label: "Check In",
      render: (record) => record.checkIn || "Not recorded",
    },
    {
      key: "checkOut",
      label: "Check Out",
      render: (record) => record.checkOut || "Not recorded",
    },
    {
      key: "status",
      label: "Status",
      render: (record) => (
        <span className="cs-badge cs-badge--success">{record.status}</span>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="STAFF WORKSPACE · ATTENDANCE"
        title="My Attendance"
        subtitle="Track your daily attendance, check-ins, and working hours."
      />

      {error && (
        <AlertBox
          tone="danger"
          message={error}
          actionLabel="Retry"
          onAction={loadAttendance}
        />
      )}

      {loading ? (
        <div className="cs-panel">Loading attendance...</div>
      ) : (
        <>
          <section className="cs-stats-grid cs-stats-grid--3">
            <StatCard
              title="Today's Date"
              value={today}
              icon={<CalendarIcon size={19} />}
              tone="teal"
            />
            <StatCard
              title="Attendance Status"
              value={status}
              icon={<CheckCircleIcon size={19} />}
              tone={status === "Not Checked In" ? "amber" : "green"}
            />
            <StatCard
              title="Working Shift"
              value={shiftLabel}
              caption={shiftHours}
              icon={<ClockIcon size={19} />}
              tone="blue"
            />
          </section>

          <section className="cs-panel">
            <div className="cs-panel__header">
              <div>
                <h2>Attendance Check In / Check Out</h2>
                <p>Record your shift start and completion timestamps.</p>
              </div>
              <span
                className={`cs-badge ${
                  status === "Not Checked In"
                    ? "cs-badge--warning"
                    : "cs-badge--success"
                }`}
              >
                {status}
              </span>
            </div>

            <div className="cs-form-grid" style={{ marginBottom: 18 }}>
              <div className="cs-metric-tile">
                <span>Check-in</span>
                <strong style={{ fontSize: 18 }}>
                  {checkIn || "Not recorded"}
                </strong>
              </div>
              <div className="cs-metric-tile">
                <span>Check-out</span>
                <strong style={{ fontSize: 18 }}>
                  {checkOut || "Not recorded"}
                </strong>
              </div>
            </div>

            <div className="cs-form-actions">
              <button
                type="button"
                className="cs-btn cs-btn--primary"
                onClick={handleCheckIn}
                disabled={status !== "Not Checked In"}
              >
                Check In
              </button>

              <button
                type="button"
                className="cs-btn cs-btn--soft"
                onClick={handleCheckOut}
                disabled={status !== "Checked In"}
              >
                Check Out
              </button>
            </div>
          </section>

          <section className="cs-panel">
            <div className="cs-panel__header">
              <div>
                <h2>Attendance History</h2>
                <p>Recent daily attendance records</p>
              </div>
            </div>

            <DataTable
              columns={columns}
              rows={records}
              emptyTitle="No attendance records yet"
              emptyMessage="Check in to create your first attendance log."
            />
          </section>
        </>
      )}
    </div>
  );
}

export default Attendance;
