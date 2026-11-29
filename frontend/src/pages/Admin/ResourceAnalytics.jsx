import { useCallback, useEffect, useState } from "react";
import PageHeader from "../../components/PageHeader";
import StatCard from "../../components/StatCard";
import AlertBox from "../../components/AlertBox";
import {
  ActivityIcon,
  BedIcon,
  CheckCircleIcon,
  RefreshIcon,
  UsersIcon,
} from "../../components/Icons";
import { getAdminDashboardStats, getBeds, getStaff } from "../../services/adminApi";
import {
  getBedOccupancyForecast,
  getWaitTimeEstimate,
} from "../../services/careSyncApi";

const ResourceAnalytics = () => {
  const [period, setPeriod] = useState("Today");
  const [beds, setBeds] = useState([]);
  const [staff, setStaff] = useState([]);
  const [platformStats, setPlatformStats] = useState(null);
  const [bedForecast, setBedForecast] = useState(null);
  const [waitEstimate, setWaitEstimate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchResources = useCallback(async () => {
    try {
      setError("");
      setLoading(true);

      const [bedData, staffData, statsData, forecastData, waitData] =
        await Promise.all([
          getBeds(),
          getStaff(),
          getAdminDashboardStats(),
          getBedOccupancyForecast(7).catch(() => null),
          getWaitTimeEstimate().catch(() => null),
        ]);

      setBeds(bedData);
      setStaff(staffData);
      setPlatformStats(statsData);
      setBedForecast(forecastData);
      setWaitEstimate(waitData);
    } catch (err) {
      console.error("Unable to load resource analytics:", err);
      setError("Unable to load resource data. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [bedData, staffData, statsData, forecastData, waitData] =
          await Promise.all([
            getBeds(),
            getStaff(),
            getAdminDashboardStats(),
            getBedOccupancyForecast(7).catch(() => null),
            getWaitTimeEstimate().catch(() => null),
          ]);
        if (!cancelled) {
          setBeds(bedData);
          setStaff(staffData);
          setPlatformStats(statsData);
          setBedForecast(forecastData);
          setWaitEstimate(waitData);
        }
      } catch (err) {
        console.error("Unable to load resource analytics:", err);
        if (!cancelled) {
          setError("Unable to load resource data. Please try again.");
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
  }, []);

  const getPeriodStart = () => {
    const now = new Date();
    const start = new Date(now);

    if (period === "Today") {
      start.setHours(0, 0, 0, 0);
    } else if (period === "Week") {
      start.setHours(0, 0, 0, 0);
      const day = start.getDay();
      start.setDate(start.getDate() - (day === 0 ? 6 : day - 1));
    } else {
      start.setDate(1);
      start.setHours(0, 0, 0, 0);
    }

    return start;
  };

  const periodStart = getPeriodStart();

  const bedsAddedInPeriod = beds.filter(
    (bed) => bed.createdAt && new Date(bed.createdAt) >= periodStart
  ).length;

  const staffAddedInPeriod = staff.filter(
    (member) => member.createdAt && new Date(member.createdAt) >= periodStart
  ).length;

  const totalBeds = beds.length;
  const occupiedBeds = beds.filter((bed) => bed.status === "Occupied").length;
  const availableBeds = beds.filter((bed) => bed.status === "Available").length;

  const totalStaff = staff.length;
  const onDutyStaff = staff.filter(
    (member) => member.status === "On Duty"
  ).length;
  const offDutyStaff = staff.filter(
    (member) => member.status === "Off Duty"
  ).length;

  const occupancyRate = totalBeds
    ? Math.round((occupiedBeds / totalBeds) * 100)
    : 0;

  const staffDutyRate = totalStaff
    ? Math.round((onDutyStaff / totalStaff) * 100)
    : 0;

  if (loading) {
    return (
      <div>
        <PageHeader
          eyebrow="ADMINISTRATION · REPORTS"
          title="Resource Analytics"
          subtitle="Monitor current hospital beds and staff resources."
        />
        <div className="cs-panel">Loading resource data...</div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow="ADMINISTRATION / REPORTS"
        title="Resource Analytics"
        subtitle="Monitor current hospital beds and staff resources."
        actions={
          <>
            <select
              className="cs-select cs-select--compact"
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
              aria-label="Record creation period"
            >
              <option value="Today">Today</option>
              <option value="Week">This Week</option>
              <option value="Month">This Month</option>
            </select>

            <button
              type="button"
              className="cs-btn cs-btn--primary"
              onClick={fetchResources}
            >
              <RefreshIcon size={15} />
              <span>Refresh</span>
            </button>
          </>
        }
      />

      {error && (
        <AlertBox
          tone="danger"
          message={error}
          actionLabel="Retry"
          onAction={fetchResources}
        />
      )}

      <section className="cs-stats-grid">
        <StatCard
          title="Total Beds"
          value={totalBeds}
          caption="Current database records"
          icon={<BedIcon size={19} />}
          tone="blue"
        />
        <StatCard
          title="Occupied Beds"
          value={occupiedBeds}
          caption="Currently marked occupied"
          icon={<ActivityIcon size={19} />}
          tone="amber"
        />
        <StatCard
          title="Available Beds"
          value={availableBeds}
          caption="Currently marked available"
          icon={<CheckCircleIcon size={19} />}
          tone="green"
        />
        <StatCard
          title="Total Staff"
          value={totalStaff}
          caption="Current database records"
          icon={<UsersIcon size={19} />}
          tone="teal"
        />
      </section>

      <section className="cs-grid-2">
        <div className="cs-panel" style={{ marginBottom: 0 }}>
          <div className="cs-panel__header">
            <div>
              <h2>Bed Occupancy</h2>
              <p>Live ward utilization</p>
            </div>
            <strong
              style={{
                fontFamily: "var(--cs-font-display)",
                fontSize: 22,
                color: "var(--cs-primary)",
              }}
            >
              {occupancyRate}%
            </strong>
          </div>

          <div className="cs-progress-track" style={{ marginBottom: 12 }}>
            <div
              className="cs-progress-fill"
              style={{ width: `${occupancyRate}%` }}
            />
          </div>

          <p style={{ color: "var(--cs-text-muted)", fontSize: 13 }}>
            {occupiedBeds} occupied out of {totalBeds} total beds.
          </p>
        </div>

        <div className="cs-panel" style={{ marginBottom: 0 }}>
          <div className="cs-panel__header">
            <div>
              <h2>Staff Duty Overview</h2>
              <p>Active shift coverage</p>
            </div>
            <strong
              style={{
                fontFamily: "var(--cs-font-display)",
                fontSize: 22,
                color: "var(--cs-success)",
              }}
            >
              {staffDutyRate}%
            </strong>
          </div>

          <div className="cs-progress-track" style={{ marginBottom: 14 }}>
            <div
              className="cs-progress-fill cs-progress-fill--success"
              style={{ width: `${staffDutyRate}%` }}
            />
          </div>

          <div className="cs-detail-list">
            <div className="cs-detail-row">
              <span>On Duty</span>
              <strong>{onDutyStaff}</strong>
            </div>
            <div className="cs-detail-row">
              <span>Off Duty</span>
              <strong>{offDutyStaff}</strong>
            </div>
          </div>
        </div>
      </section>

      <section className="cs-panel" style={{ marginBottom: 0 }}>
        <div className="cs-panel__header">
          <div>
            <h2>Resource Summary</h2>
            <p>Creation activity and current totals</p>
          </div>
        </div>

        <div className="cs-detail-list">
          <div className="cs-detail-row">
            <span>Beds added during {period}</span>
            <strong>{bedsAddedInPeriod}</strong>
          </div>
          <div className="cs-detail-row">
            <span>Staff added during {period}</span>
            <strong>{staffAddedInPeriod}</strong>
          </div>
          <div className="cs-detail-row">
            <span>Total beds</span>
            <strong>{totalBeds}</strong>
          </div>
          <div className="cs-detail-row">
            <span>Total staff</span>
            <strong>{totalStaff}</strong>
          </div>
          {platformStats && (
            <>
              <div className="cs-detail-row">
                <span>Registered patients</span>
                <strong>{platformStats.patients ?? 0}</strong>
              </div>
              <div className="cs-detail-row">
                <span>Active doctors</span>
                <strong>{platformStats.doctors ?? 0}</strong>
              </div>
              <div className="cs-detail-row">
                <span>Total appointments</span>
                <strong>{platformStats.appointments ?? 0}</strong>
              </div>
              <div className="cs-detail-row">
                <span>Active inpatient admissions</span>
                <strong>{platformStats.admissions?.active ?? 0}</strong>
              </div>
              <div className="cs-detail-row">
                <span>Active hospital departments</span>
                <strong>{platformStats.departments ?? 0}</strong>
              </div>
            </>
          )}
        </div>

        <p className="cs-demo-note" style={{ textAlign: "left" }}>
          The period selector filters bed and staff records by creation date.
          Hospital occupancy, duty coverage, patient, doctor, admission, and
          appointment metrics reflect live CareSync database totals.
        </p>
      </section>

      {bedForecast && (
        <section className="cs-panel" style={{ marginTop: 22, marginBottom: 0 }}>
          <div className="cs-panel__header">
            <div>
              <h2>Bed Occupancy Forecast (Next {bedForecast.horizonDays} Days)</h2>
              <p>{bedForecast.modelType}</p>
            </div>
            <span
              className={`cs-badge ${
                bedForecast.sufficiency?.sufficient
                  ? "cs-badge--success"
                  : "cs-badge--warning"
              }`}
            >
              {bedForecast.sufficiency?.sufficient
                ? "Sufficient History"
                : "Insufficient History · Heuristic Baseline"}
            </span>
          </div>

          <AlertBox
            tone={bedForecast.sufficiency?.sufficient ? "info" : "warning"}
            title="Forecast Basis & Sufficiency"
            message={bedForecast.basis}
          />

          <div className="cs-metric-tiles">
            <div className="cs-metric-tile">
              <span>Current Occupancy</span>
              <strong>{bedForecast.summary?.currentOccupancyRatePct ?? 0}%</strong>
            </div>
            <div className="cs-metric-tile">
              <span>Projected Day +{bedForecast.horizonDays}</span>
              <strong>{bedForecast.summary?.projectedEndOccupancyRatePct ?? 0}%</strong>
            </div>
            <div className="cs-metric-tile">
              <span>Recorded Discharges</span>
              <strong>{bedForecast.historySummary?.dischargedCount ?? 0}</strong>
            </div>
            <div className="cs-metric-tile">
              <span>Avg Stay (ALOS)</span>
              <strong>
                {bedForecast.historySummary?.avgLengthOfStayDays !== null &&
                bedForecast.historySummary?.avgLengthOfStayDays !== undefined
                  ? `${bedForecast.historySummary.avgLengthOfStayDays}d`
                  : "N/A"}
              </strong>
            </div>
          </div>

          <div className="cs-grid-2" style={{ marginTop: 14, marginBottom: 16 }}>
            <div className="cs-table-wrap">
              <table className="cs-table" style={{ minWidth: 360 }}>
                <thead>
                  <tr>
                    <th>Bed Category</th>
                    <th>Occupied</th>
                    <th>Available</th>
                    <th>Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {(bedForecast.current?.byCategory || []).map((cat) => (
                    <tr key={cat.category}>
                      <td><strong>{cat.category}</strong></td>
                      <td>{cat.occupied} / {cat.total}</td>
                      <td>{cat.available}</td>
                      <td>
                        <span className="cs-badge cs-badge--info">{cat.occupancyPct}%</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="cs-table-wrap">
              <table className="cs-table" style={{ minWidth: 360 }}>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Est. Occupied</th>
                    <th>Est. Free</th>
                    <th>Scheduled Queue</th>
                  </tr>
                </thead>
                <tbody>
                  {(bedForecast.forecast || []).map((day) => (
                    <tr key={day.date}>
                      <td><strong>{day.label}</strong></td>
                      <td>{day.projectedOccupiedBeds} ({day.projectedOccupancyPct}%)</td>
                      <td>{day.projectedAvailableBeds}</td>
                      <td>{day.scheduledAppointmentsOnDate}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div style={{ fontSize: 12, color: "var(--cs-text-muted)" }}>
            <strong>Forecast Limitations:</strong>
            <ul style={{ margin: "4px 0 0 18px" }}>
              {(bedForecast.limitations || []).map((note, idx) => (
                <li key={idx}>{note}</li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {waitEstimate && (
        <section className="cs-panel" style={{ marginTop: 22, marginBottom: 0 }}>
          <div className="cs-panel__header">
            <div>
              <h2>Consultation Queue &amp; Estimated Waiting Time</h2>
              <p>{waitEstimate.modelType}</p>
            </div>
            <span className="cs-badge cs-badge--primary">
              {waitEstimate.summary?.totalOpenQueue ?? 0} Open Appointments
            </span>
          </div>

          <AlertBox
            tone={waitEstimate.sufficiency?.sufficient ? "info" : "warning"}
            title="Queue Throughput Basis"
            message={`${waitEstimate.sufficiency?.message || ""} ${waitEstimate.basis || ""}`}
          />

          <div className="cs-metric-tiles">
            <div className="cs-metric-tile">
              <span>Overall Est. Wait</span>
              <strong>
                {waitEstimate.summary?.totalOpenQueue > 0
                  ? `${waitEstimate.summary.estimatedOverallWaitMinutes?.min}–${waitEstimate.summary.estimatedOverallWaitMinutes?.max} min`
                  : "0 min"}
              </strong>
            </div>
            <div className="cs-metric-tile">
              <span>Waiting Review</span>
              <strong>{waitEstimate.summary?.waitingRequests ?? 0}</strong>
            </div>
            <div className="cs-metric-tile">
              <span>Confirmed Queue</span>
              <strong>{waitEstimate.summary?.confirmedQueue ?? 0}</strong>
            </div>
            <div className="cs-metric-tile">
              <span>Active Doctors</span>
              <strong>{waitEstimate.summary?.activeDoctors ?? 0}</strong>
            </div>
          </div>

          <div className="cs-table-wrap" style={{ marginTop: 14 }}>
            <table className="cs-table">
              <thead>
                <tr>
                  <th>Department</th>
                  <th>Active Doctors</th>
                  <th>Waiting / Confirmed</th>
                  <th>Est. Wait Range</th>
                  <th>Congestion</th>
                </tr>
              </thead>
              <tbody>
                {(waitEstimate.byDepartment || []).map((dept) => (
                  <tr key={dept.departmentCode}>
                    <td><strong>{dept.departmentName}</strong></td>
                    <td>{dept.activeDoctors}</td>
                    <td>{dept.waitingRequests} waiting · {dept.confirmedQueue} confirmed</td>
                    <td>
                      {dept.estimatedWaitRangeMinutes
                        ? `${dept.estimatedWaitRangeMinutes.min}–${dept.estimatedWaitRangeMinutes.max} min`
                        : "Unassigned doctor pool"}
                    </td>
                    <td>
                      <span
                        className={`cs-badge ${
                          dept.congestionLevel === "High"
                            ? "cs-badge--danger"
                            : dept.congestionLevel === "Moderate"
                            ? "cs-badge--warning"
                            : "cs-badge--success"
                        }`}
                      >
                        {dept.congestionLevel}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};

export default ResourceAnalytics;
