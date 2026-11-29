import { useCallback, useEffect, useState } from "react";
import PageHeader from "../../components/PageHeader";
import StatCard from "../../components/StatCard";
import DataTable from "../../components/DataTable";
import AlertBox from "../../components/AlertBox";
import ConfirmModal from "../../components/ConfirmModal";
import {
  ActivityIcon,
  BedIcon,
  CheckCircleIcon,
  CloseIcon,
  PlusIcon,
  SearchIcon,
} from "../../components/Icons";
import {
  getBeds,
  addBed,
  updateBed,
  deleteBed,
} from "../../services/adminApi";

const initialForm = {
  bedNumber: "",
  ward: "",
  type: "General",
  status: "Available",
};

const BedManagement = () => {
  const [beds, setBeds] = useState([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [confirmBed, setConfirmBed] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchBeds = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getBeds();
      setBeds(data);
      setError("");
    } catch (err) {
      setError("Unable to load beds: " + err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const data = await getBeds();
        if (!cancelled) {
          setBeds(data);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError("Unable to load beds: " + err.message);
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

  const handleAdd = () => {
    setForm(initialForm);
    setEditingId(null);
    setError("");
    setSuccess("");
    setShowForm(true);
  };

  const handleEdit = (bed) => {
    setForm({
      bedNumber: bed.bedNumber,
      ward: bed.ward,
      type: bed.type,
      status: bed.status,
    });
    setEditingId(bed._id);
    setError("");
    setSuccess("");
    setShowForm(true);
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    try {
      if (editingId) {
        await updateBed(editingId, form);
        setSuccess("Bed updated successfully.");
      } else {
        await addBed(form);
        setSuccess("Bed added successfully.");
      }

      setShowForm(false);
      setForm(initialForm);
      setEditingId(null);
      await fetchBeds();
    } catch (err) {
      setError(err.message || "Unable to save bed.");
    }
  };

  const handleDelete = (id, bedNumber) => {
    setConfirmBed({ id, bedNumber });
  };

  const confirmDeleteBed = async () => {
    if (!confirmBed) return;
    setDeleting(true);
    setError("");
    setSuccess("");

    try {
      await deleteBed(confirmBed.id);
      setConfirmBed(null);
      setSuccess("Bed deleted successfully.");
      await fetchBeds();
    } catch (err) {
      setConfirmBed(null);
      setError(err.message || "Unable to delete bed.");
    } finally {
      setDeleting(false);
    }
  };

  const filteredBeds = beds.filter((bed) => {
    const query = search.toLowerCase();

    const matchesSearch =
      bed.bedNumber.toLowerCase().includes(query) ||
      bed.ward.toLowerCase().includes(query);

    const matchesFilter = filter === "All" || bed.status === filter;

    return matchesSearch && matchesFilter;
  });

  const available = beds.filter((bed) => bed.status === "Available").length;
  const occupied = beds.filter((bed) => bed.status === "Occupied").length;
  const occupancyRate = beds.length
    ? Math.round((occupied / beds.length) * 100)
    : 0;

  const closeForm = () => {
    setShowForm(false);
    setForm(initialForm);
    setEditingId(null);
    setError("");
  };

  const columns = [
    {
      key: "bedNumber",
      label: "Bed Number",
      render: (bed) => (
        <strong style={{ color: "var(--cs-primary)" }}>{bed.bedNumber}</strong>
      ),
    },
    { key: "ward", label: "Ward" },
    {
      key: "type",
      label: "Bed Type",
      render: (bed) => (
        <span className="cs-badge cs-badge--neutral">{bed.type}</span>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (bed) => (
        <span
          className={`cs-badge ${
            bed.status === "Available"
              ? "cs-badge--success"
              : "cs-badge--warning"
          }`}
        >
          {bed.status}
        </span>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      render: (bed) => (
        <div className="cs-form-actions">
          <button
            type="button"
            className="cs-btn cs-btn--soft cs-btn--sm"
            onClick={() => handleEdit(bed)}
          >
            Edit
          </button>
          <button
            type="button"
            className="cs-btn cs-btn--danger cs-btn--sm"
            onClick={() => handleDelete(bed._id, bed.bedNumber)}
          >
            Delete
          </button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="ADMINISTRATION · HOSPITAL RESOURCES"
        title="Bed Management"
        subtitle="Monitor bed availability and occupancy across hospital wards."
        actions={
          <button
            type="button"
            className="cs-btn cs-btn--primary"
            onClick={handleAdd}
          >
            <PlusIcon size={16} />
            <span>Add New Bed</span>
          </button>
        }
      />

      {error && (
        <AlertBox
          tone="danger"
          title="Attention"
          message={error}
          onDismiss={() => setError("")}
        />
      )}

      {success && (
        <AlertBox
          tone="success"
          title="Success"
          message={success}
          onDismiss={() => setSuccess("")}
        />
      )}

      <section className="cs-stats-grid cs-stats-grid--3">
        <StatCard
          title="Total Beds"
          value={beds.length}
          caption="Registered hospital beds"
          icon={<BedIcon size={19} />}
          tone="blue"
        />
        <StatCard
          title="Available Beds"
          value={available}
          caption="Ready for allocation"
          icon={<CheckCircleIcon size={19} />}
          tone="green"
        />
        <StatCard
          title="Occupied Beds"
          value={occupied}
          caption="Currently occupied"
          icon={<ActivityIcon size={19} />}
          tone="amber"
        />
      </section>

      <section className="cs-panel">
        <div className="cs-panel__header">
          <div>
            <h2>Bed Occupancy Overview</h2>
            <p>Current utilization of registered hospital beds</p>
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

        <div
          className="cs-progress-track"
          role="progressbar"
          aria-label="Bed occupancy"
          aria-valuenow={occupancyRate}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="cs-progress-fill cs-progress-fill--warning"
            style={{ width: `${occupancyRate}%` }}
          />
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            marginTop: 8,
            fontSize: 12,
            color: "var(--cs-text-muted)",
          }}
        >
          <span>{occupied} occupied</span>
          <span>{available} available</span>
        </div>
      </section>

      {showForm && (
        <section className="cs-panel">
          <div className="cs-panel__header">
            <div>
              <h2>{editingId ? "Edit Bed Details" : "Register New Bed"}</h2>
              <p>
                {editingId
                  ? "Update the selected bed information."
                  : "Enter the details to add a bed to the hospital."}
              </p>
            </div>
            <button
              type="button"
              className="cs-icon-btn"
              onClick={closeForm}
              aria-label="Close form"
            >
              <CloseIcon size={16} />
            </button>
          </div>

          <form className="cs-form" onSubmit={handleSubmit}>
            <div className="cs-form-grid cs-form-grid--4">
              <div className="cs-field">
                <label htmlFor="bedNumber">Bed Number</label>
                <input
                  id="bedNumber"
                  className="cs-input"
                  name="bedNumber"
                  value={form.bedNumber}
                  onChange={handleChange}
                  placeholder="e.g. BED-101"
                  required
                />
              </div>

              <div className="cs-field">
                <label htmlFor="ward">Ward</label>
                <input
                  id="ward"
                  className="cs-input"
                  name="ward"
                  value={form.ward}
                  onChange={handleChange}
                  placeholder="e.g. General Ward"
                  required
                />
              </div>

              <div className="cs-field">
                <label htmlFor="type">Bed Type</label>
                <select
                  id="type"
                  className="cs-select"
                  name="type"
                  value={form.type}
                  onChange={handleChange}
                >
                  <option value="General">General</option>
                  <option value="ICU">ICU</option>
                  <option value="Private">Private</option>
                  <option value="Emergency">Emergency</option>
                </select>
              </div>

              <div className="cs-field">
                <label htmlFor="status">Status</label>
                <select
                  id="status"
                  className="cs-select"
                  name="status"
                  value={form.status}
                  onChange={handleChange}
                >
                  <option value="Available">Available</option>
                  <option value="Occupied">Occupied</option>
                </select>
              </div>
            </div>

            <div className="cs-form-actions">
              <button type="submit" className="cs-btn cs-btn--primary">
                {editingId ? "Update Bed" : "Save Bed"}
              </button>
              <button
                type="button"
                className="cs-btn cs-btn--secondary"
                onClick={closeForm}
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="cs-panel">
        <div className="cs-panel__header">
          <div>
            <h2>Bed Directory</h2>
            <p>View and manage all registered hospital beds.</p>
          </div>
          <span className="cs-badge cs-badge--primary">
            {filteredBeds.length} records
          </span>
        </div>

        <div className="cs-toolbar">
          <div className="cs-search-box">
            <SearchIcon size={16} />
            <input
              type="search"
              placeholder="Search by bed number or ward..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search beds"
            />
          </div>

          <select
            className="cs-select cs-select--compact"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            aria-label="Filter beds by status"
          >
            <option value="All">All Beds</option>
            <option value="Available">Available</option>
            <option value="Occupied">Occupied</option>
          </select>
        </div>

        <DataTable
          columns={columns}
          rows={filteredBeds}
          loading={loading}
          loadingText="Loading beds..."
          emptyTitle="No beds found"
          emptyMessage={
            search || filter !== "All"
              ? "Try changing your search or filter."
              : "Add a new bed to get started."
          }
        />
      </section>

      <ConfirmModal
        open={Boolean(confirmBed)}
        onClose={() => {
          if (!deleting) setConfirmBed(null);
        }}
        onConfirm={confirmDeleteBed}
        title="Delete Bed"
        message={
          confirmBed
            ? `Are you sure you want to remove bed ${confirmBed.bedNumber} from hospital inventory?`
            : ""
        }
        confirmLabel="Delete Bed"
        loading={deleting}
      />
    </div>
  );
};

export default BedManagement;
