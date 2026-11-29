import { useCallback, useEffect, useState } from "react";
import PageHeader from "../../components/PageHeader";
import StatCard from "../../components/StatCard";
import DataTable from "../../components/DataTable";
import AlertBox from "../../components/AlertBox";
import ConfirmModal from "../../components/ConfirmModal";
import {
  CheckCircleIcon,
  ClockIcon,
  PlusIcon,
  SearchIcon,
  UsersIcon,
} from "../../components/Icons";
import {
  getStaff,
  addStaff,
  updateStaff,
  deleteStaff,
} from "../../services/adminApi";

const initialForm = {
  staffId: "",
  password: "",
  name: "",
  role: "Nurse",
  department: "",
  shift: "Morning",
  status: "Off Duty",
};

const StaffManagement = () => {
  const [staff, setStaff] = useState([]);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("All");
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [confirmStaff, setConfirmStaff] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchStaff = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getStaff();
      setStaff(data);
      setError("");
    } catch (err) {
      setError("Unable to load staff: " + err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const data = await getStaff();
        if (!cancelled) {
          setStaff(data);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError("Unable to load staff: " + err.message);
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

  const handleEdit = (person) => {
    setForm({
      staffId: person.staffId,
      password: "",
      name: person.name,
      role: person.role,
      department: person.department,
      shift: person.shift,
      status: person.status,
    });
    setEditingId(person._id);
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
        await updateStaff(editingId, form);
        setSuccess("Staff member updated successfully.");
      } else {
        await addStaff(form);
        setSuccess("Staff member added successfully.");
      }

      setShowForm(false);
      setForm(initialForm);
      setEditingId(null);
      await fetchStaff();
    } catch (err) {
      setError(err.message || "Unable to save staff member.");
    }
  };

  const handleDelete = (id, staffId) => {
    setConfirmStaff({ id, staffId });
  };

  const confirmDeleteStaff = async () => {
    if (!confirmStaff) return;
    setDeleting(true);
    setError("");
    setSuccess("");

    try {
      await deleteStaff(confirmStaff.id);
      setConfirmStaff(null);
      setSuccess("Staff member deleted successfully.");
      await fetchStaff();
    } catch (err) {
      setConfirmStaff(null);
      setError(err.message || "Unable to delete staff member.");
    } finally {
      setDeleting(false);
    }
  };

  const filteredStaff = staff.filter((person) => {
    const matchesSearch =
      person.name.toLowerCase().includes(search.toLowerCase()) ||
      person.staffId.toLowerCase().includes(search.toLowerCase()) ||
      person.department.toLowerCase().includes(search.toLowerCase());

    const matchesRole = roleFilter === "All" || person.role === roleFilter;

    return matchesSearch && matchesRole;
  });

  const onDuty = staff.filter((person) => person.status === "On Duty").length;
  const offDuty = staff.filter((person) => person.status === "Off Duty").length;

  const columns = [
    {
      key: "staffId",
      label: "Staff ID",
      render: (person) => (
        <strong style={{ color: "var(--cs-primary)" }}>{person.staffId}</strong>
      ),
    },
    { key: "name", label: "Name" },
    { key: "role", label: "Role" },
    { key: "department", label: "Department" },
    { key: "shift", label: "Shift" },
    {
      key: "status",
      label: "Status",
      render: (person) => (
        <span
          className={`cs-badge ${
            person.status === "On Duty"
              ? "cs-badge--success"
              : "cs-badge--warning"
          }`}
        >
          {person.status}
        </span>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      render: (person) => (
        <div className="cs-form-actions">
          <button
            type="button"
            className="cs-btn cs-btn--soft cs-btn--sm"
            onClick={() => handleEdit(person)}
          >
            Edit
          </button>
          <button
            type="button"
            className="cs-btn cs-btn--danger cs-btn--sm"
            onClick={() => handleDelete(person._id, person.staffId)}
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
        eyebrow="ADMINISTRATION · PEOPLE"
        title="Staff Management"
        subtitle="View staff information, departments, shifts, and duty status."
        actions={
          <button
            type="button"
            className="cs-btn cs-btn--primary"
            onClick={handleAdd}
          >
            <PlusIcon size={16} />
            <span>Add Staff</span>
          </button>
        }
      />

      {error && (
        <AlertBox
          tone="danger"
          message={error}
          onDismiss={() => setError("")}
        />
      )}

      {success && (
        <AlertBox
          tone="success"
          message={success}
          onDismiss={() => setSuccess("")}
        />
      )}

      <section className="cs-stats-grid cs-stats-grid--3">
        <StatCard
          title="Total Staff Members"
          value={staff.length}
          icon={<UsersIcon size={19} />}
          tone="blue"
        />
        <StatCard
          title="On Duty"
          value={onDuty}
          icon={<CheckCircleIcon size={19} />}
          tone="green"
        />
        <StatCard
          title="Off Duty"
          value={offDuty}
          icon={<ClockIcon size={19} />}
          tone="amber"
        />
      </section>

      {showForm && (
        <section className="cs-panel">
          <div className="cs-panel__header">
            <div>
              <h2>{editingId ? "Edit Staff Member" : "Add New Staff Member"}</h2>
              <p>Configure staff role, department, shift, and sign-in credentials.</p>
            </div>
          </div>

          <form className="cs-form" onSubmit={handleSubmit}>
            <div className="cs-form-grid">
              <div className="cs-field">
                <label htmlFor="staff-id-input">Staff ID</label>
                <input
                  id="staff-id-input"
                  className="cs-input"
                  name="staffId"
                  value={form.staffId}
                  onChange={handleChange}
                  placeholder="e.g. STF-101"
                  required
                />
              </div>

              <div className="cs-field">
                <label htmlFor="staff-name-input">Full Name</label>
                <input
                  id="staff-name-input"
                  className="cs-input"
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  placeholder="Enter staff name"
                  required
                />
              </div>

              <div className="cs-field">
                <label htmlFor="staff-pass-input">
                  {editingId ? "New Password (optional)" : "Sign-in Password"}
                </label>
                <input
                  id="staff-pass-input"
                  className="cs-input"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  value={form.password}
                  onChange={handleChange}
                  placeholder={
                    editingId
                      ? "Leave blank to keep current password"
                      : "At least 8 characters"
                  }
                  minLength={8}
                  required={!editingId}
                />
              </div>

              <div className="cs-field">
                <label htmlFor="staff-role-input">Role</label>
                <select
                  id="staff-role-input"
                  className="cs-select"
                  name="role"
                  value={form.role}
                  onChange={handleChange}
                >
                  <option value="Nurse">Nurse</option>
                  <option value="Technician">Technician</option>
                  <option value="Receptionist">Receptionist</option>
                </select>
              </div>

              <div className="cs-field">
                <label htmlFor="staff-dept-input">Department</label>
                <input
                  id="staff-dept-input"
                  className="cs-input"
                  name="department"
                  value={form.department}
                  onChange={handleChange}
                  placeholder="e.g. ICU"
                  required
                />
              </div>

              <div className="cs-field">
                <label htmlFor="staff-shift-input">Shift</label>
                <select
                  id="staff-shift-input"
                  className="cs-select"
                  name="shift"
                  value={form.shift}
                  onChange={handleChange}
                >
                  <option value="Morning">Morning</option>
                  <option value="Evening">Evening</option>
                  <option value="Night">Night</option>
                </select>
              </div>

              <div className="cs-field">
                <label htmlFor="staff-status-input">Duty Status</label>
                <select
                  id="staff-status-input"
                  className="cs-select"
                  name="status"
                  value={form.status}
                  onChange={handleChange}
                >
                  <option value="On Duty">On Duty</option>
                  <option value="Off Duty">Off Duty</option>
                </select>
              </div>
            </div>

            <div className="cs-form-actions">
              <button type="submit" className="cs-btn cs-btn--primary">
                {editingId ? "Update Staff" : "Save Staff"}
              </button>

              <button
                type="button"
                className="cs-btn cs-btn--secondary"
                onClick={() => {
                  setShowForm(false);
                  setForm(initialForm);
                  setEditingId(null);
                }}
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
            <h2>Staff Directory</h2>
            <p>Active staff records registered in CareSync.</p>
          </div>
          <span className="cs-badge cs-badge--primary">
            {filteredStaff.length} members
          </span>
        </div>

        <div className="cs-toolbar">
          <div className="cs-search-box">
            <SearchIcon size={16} />
            <input
              type="search"
              placeholder="Search by name, ID, or department..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <select
            className="cs-select cs-select--compact"
            value={roleFilter}
            onChange={(event) => setRoleFilter(event.target.value)}
            aria-label="Filter staff by role"
          >
            <option value="All">All Roles</option>
            <option value="Nurse">Nurse</option>
            <option value="Technician">Technician</option>
            <option value="Receptionist">Receptionist</option>
          </select>
        </div>

        <DataTable
          columns={columns}
          rows={filteredStaff}
          loading={loading}
          loadingText="Loading staff..."
          emptyTitle="No staff members found"
          emptyMessage="Try adjusting your search or role filter."
        />

        <p className="cs-demo-note" style={{ textAlign: "left" }}>
          Staff information is loaded from the hospital database.
        </p>
      </section>

      <ConfirmModal
        open={Boolean(confirmStaff)}
        onClose={() => {
          if (!deleting) setConfirmStaff(null);
        }}
        onConfirm={confirmDeleteStaff}
        title="Delete Staff Account"
        message={
          confirmStaff
            ? `Are you sure you want to delete staff member ${confirmStaff.staffId}?`
            : ""
        }
        confirmLabel="Delete Staff"
        loading={deleting}
      />
    </div>
  );
};

export default StaffManagement;
