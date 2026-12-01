import { useMemo, useState } from "react";
import PageHeader from "../../components/PageHeader";
import StatCard from "../../components/StatCard";
import DataTable from "../../components/DataTable";
import AlertBox from "../../components/AlertBox";
import {
  ArrowRightIcon,
  CalendarIcon,
  CheckCircleIcon,
  ClipboardIcon,
  ClockIcon,
  SearchIcon,
} from "../../components/Icons";

export default function DoctorAppointments({
  appointments = [],
  onSelect,
  onStatusChange,
  loading = false,
  error = "",
}) {
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState("All");

  const filters = ["All", "Pending", "Confirmed", "Completed", "Rejected"];

  const counts = {
    All: appointments.length,
    Pending: appointments.filter((item) => item.status === "Waiting").length,
    Confirmed: appointments.filter((item) => item.status === "Confirmed").length,
    Completed: appointments.filter((item) => item.status === "Completed").length,
    Rejected: appointments.filter((item) => item.status === "Rejected").length,
  };

  const filteredAppointments = useMemo(() => {
    return appointments.filter((appointment) => {
      const matchesSearch = `
        ${appointment.name}
        ${appointment.type}
        ${appointment.status}
      `
        .toLowerCase()
        .includes(search.toLowerCase());

      const matchesFilter =
        activeFilter === "All" ||
        (activeFilter === "Pending"
          ? appointment.status === "Waiting"
          : appointment.status === activeFilter);

      return matchesSearch && matchesFilter;
    });
  }, [appointments, search, activeFilter]);

  const getStatusTone = (status) => {
    switch (status) {
      case "Confirmed":
        return "cs-badge--success";
      case "Waiting":
        return "cs-badge--warning";
      case "Completed":
        return "cs-badge--info";
      case "Rejected":
        return "cs-badge--danger";
      default:
        return "cs-badge--neutral";
    }
  };

  const displayStatus = (status) => (status === "Waiting" ? "Pending" : status);

  const columns = [
    {
      key: "name",
      label: "Patient",
      render: (appointment) => (
        <div className="cs-entity-cell">
          <span className={`cs-avatar cs-avatar--sm cs-avatar--${appointment.color}`}>
            {appointment.initials}
          </span>
          <strong>{appointment.name}</strong>
        </div>
      ),
    },
    { key: "type", label: "Visit Type" },
    { key: "time", label: "Time" },
    {
      key: "status",
      label: "Status",
      render: (appointment) => (
        <span className={`cs-badge ${getStatusTone(appointment.status)}`}>
          {displayStatus(appointment.status)}
        </span>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      render: (appointment) => (
        <div className="cs-form-actions">
          {appointment.status === "Waiting" && (
            <>
              <button
                type="button"
                className="cs-btn cs-btn--success cs-btn--sm"
                onClick={() => onStatusChange(appointment.id, "Confirmed")}
              >
                Accept
              </button>

              <button
                type="button"
                className="cs-btn cs-btn--danger cs-btn--sm"
                onClick={() => onStatusChange(appointment.id, "Rejected")}
              >
                Reject
              </button>
            </>
          )}

          <button
            type="button"
            className="cs-btn cs-btn--secondary cs-btn--sm"
            onClick={() => onSelect(appointment)}
            aria-label={`View ${appointment.name}`}
          >
            <ArrowRightIcon size={14} />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="DOCTOR WORKSPACE · APPOINTMENTS"
        title="Appointment Management"
        subtitle="Review patient requests and manage your consultation schedule."
        actions={
          <span className="cs-badge cs-badge--primary">
            {appointments.length} Total Appointments
          </span>
        }
      />

      <section className="cs-stats-grid">
        <StatCard
          title="Total Appointments"
          value={counts.All}
          icon={<CalendarIcon size={19} />}
          tone="blue"
        />
        <StatCard
          title="Pending Requests"
          value={counts.Pending}
          icon={<ClockIcon size={19} />}
          tone="amber"
        />
        <StatCard
          title="Confirmed"
          value={counts.Confirmed}
          icon={<CheckCircleIcon size={19} />}
          tone="green"
        />
        <StatCard
          title="Completed"
          value={counts.Completed}
          icon={<ClipboardIcon size={19} />}
          tone="purple"
        />
      </section>

      <section className="cs-panel">
        <div className="cs-panel__header">
          <div>
            <h2>Appointment Schedule</h2>
            <p>Manage and review your patient consultations.</p>
          </div>
          <span className="cs-badge cs-badge--neutral">
            {filteredAppointments.length} appointments
          </span>
        </div>

        <div className="cs-toolbar">
          <div className="cs-search-box">
            <SearchIcon size={16} />
            <input
              type="text"
              placeholder="Search patient, visit type or status..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <div className="cs-filter-pills">
            {filters.map((filter) => (
              <button
                key={filter}
                type="button"
                className={`cs-filter-pill ${
                  activeFilter === filter ? "is-active" : ""
                }`}
                onClick={() => setActiveFilter(filter)}
              >
                <span>{filter}</span>
                <span className="cs-filter-pill__count">{counts[filter]}</span>
              </button>
            ))}
          </div>
        </div>

        {error && <AlertBox tone="danger" message={error} />}

        <DataTable
          columns={columns}
          rows={filteredAppointments}
          loading={loading}
          loadingText="Loading appointments from MongoDB..."
          emptyTitle={
            appointments.length === 0
              ? "No appointments scheduled"
              : "No matching appointments found"
          }
          emptyMessage={
            appointments.length === 0
              ? "Scheduled consultations will appear here."
              : "No appointments match your search or selected status."
          }
        />
      </section>

      <p className="cs-demo-note">
        Appointment records are retrieved from MongoDB. Status changes are saved
        to the database.
      </p>
    </div>
  );
}
