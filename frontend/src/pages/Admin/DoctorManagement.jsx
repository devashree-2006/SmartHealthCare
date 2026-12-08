import { useCallback, useEffect, useMemo, useState } from "react";
import PageHeader from "../../components/PageHeader";
import StatCard from "../../components/StatCard";
import DataTable from "../../components/DataTable";
import AlertBox from "../../components/AlertBox";
import Modal from "../../components/Modal";
import {
  BuildingIcon,
  CheckCircleIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  StethoscopeIcon,
} from "../../components/Icons";
import {
  createAdminDoctor,
  getAdminDoctors,
  updateAdminDoctor,
  updateAdminDoctorStatus,
} from "../../services/adminApi";
import { getDepartments } from "../../services/careSyncApi";

export default function DoctorManagement() {
  const [doctors, setDoctors] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [modalError, setModalError] = useState("");
  const [success, setSuccess] = useState("");
  const [modalForm, setModalForm] = useState(null);

  const loadDoctors = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [docList, deptList] = await Promise.all([
        getAdminDoctors(),
        getDepartments(true),
      ]);
      setDoctors(Array.isArray(docList) ? docList : []);
      setDepartments(Array.isArray(deptList) ? deptList : []);
    } catch (err) {
      setError(err.message || "Unable to load doctors.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getAdminDoctors(), getDepartments(true)])
      .then(([docList, deptList]) => {
        if (cancelled) return;
        setDoctors(Array.isArray(docList) ? docList : []);
        setDepartments(Array.isArray(deptList) ? deptList : []);
        setError("");
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || "Unable to load doctors.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredDoctors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return doctors.filter((doc) => {
      const isActive = doc.isActive !== false;
      const matchesStatus =
        statusFilter === "All" ||
        (statusFilter === "Active" ? isActive : !isActive);
      const deptName = doc.departmentId?.name || "";
      const matchesQuery =
        !q ||
        `${doc.doctorCode || ""} ${doc.name} ${doc.email} ${doc.specialization} ${deptName}`
          .toLowerCase()
          .includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [doctors, search, statusFilter]);

  const activeDoctorsCount = doctors.filter((d) => d.isActive !== false).length;
  const coveredDepartmentsCount = new Set(
    doctors.map((d) => d.departmentId?._id || d.departmentId).filter(Boolean)
  ).size;

  const openCreate = () => {
    setError("");
    setModalError("");
    setSuccess("");
    setModalForm({
      mode: "create",
      doctorCode: "",
      name: "",
      email: "",
      specialization: "",
      departmentId: departments[0]?._id || "",
      qualification: "",
      experience: "0",
      phone: "",
      hospital: "CareSync Main Hospital",
      availabilityStart: "09:00",
      availabilityEnd: "17:00",
      workingDays: [1, 2, 3, 4, 5, 6],
      password: "",
    });
  };

  const openEdit = (doc) => {
    setError("");
    setModalError("");
    setSuccess("");
    setModalForm({
      mode: "edit",
      _id: doc._id,
      doctorCode: doc.doctorCode || "",
      name: doc.name || "",
      email: doc.email || "",
      specialization: doc.specialization || "",
      departmentId: doc.departmentId?._id || doc.departmentId || "",
      qualification: doc.qualification || "",
      experience: String(doc.experience ?? 0),
      phone: doc.phone || "",
      hospital: doc.hospital || "CareSync Main Hospital",
      availabilityStart: doc.availability?.startTime || "09:00",
      availabilityEnd: doc.availability?.endTime || "17:00",
      workingDays:
        Array.isArray(doc.availability?.workingDays) && doc.availability.workingDays.length > 0
          ? doc.availability.workingDays
          : [1, 2, 3, 4, 5, 6],
    });
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (!modalForm) return;
    setSaving(true);
    setModalError("");
    setSuccess("");
    try {
      const basePayload = {
        doctorCode: modalForm.doctorCode.trim() || undefined,
        name: modalForm.name.trim(),
        email: modalForm.email.trim(),
        specialization: modalForm.specialization.trim(),
        departmentId: modalForm.departmentId || null,
        qualification: modalForm.qualification.trim(),
        experience: Number(modalForm.experience || 0),
        phone: modalForm.phone.trim(),
        hospital: modalForm.hospital.trim() || "CareSync Main Hospital",
        availability: {
          startTime: modalForm.availabilityStart || "09:00",
          endTime: modalForm.availabilityEnd || "17:00",
          workingDays:
            modalForm.workingDays?.length > 0
              ? modalForm.workingDays
              : [1, 2, 3, 4, 5, 6],
        },
      };

      if (modalForm.mode === "create") {
        const res = await createAdminDoctor({
          ...basePayload,
          password: modalForm.password,
        });
        setSuccess(res.message || "Doctor account created.");
      } else {
        const res = await updateAdminDoctor(modalForm._id, basePayload);
        setSuccess(res.message || "Doctor updated.");
      }
      setModalForm(null);
      await loadDoctors();
    } catch (err) {
      setModalError(err.message || "Unable to save doctor record.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (doc) => {
    setError("");
    setSuccess("");
    try {
      const nextActive = doc.isActive === false;
      const res = await updateAdminDoctorStatus(doc._id, nextActive);
      setSuccess(res.message || "Doctor status updated.");
      await loadDoctors();
    } catch (err) {
      setError(err.message || "Unable to update doctor status.");
    }
  };

  const columns = [
    {
      key: "doctorCode",
      label: "Code",
      render: (doc) => doc.doctorCode || "—",
    },
    {
      key: "name",
      label: "Doctor",
      render: (doc) => (
        <div>
          <strong>{doc.name}</strong>
          <div style={{ fontSize: 12, color: "var(--cs-text-muted)" }}>
            {doc.email}
          </div>
        </div>
      ),
    },
    { key: "specialization", label: "Specialization" },
    {
      key: "departmentId",
      label: "Department",
      render: (doc) => doc.departmentId?.name || "Unassigned",
    },
    {
      key: "experience",
      label: "Experience",
      render: (doc) => `${doc.experience ?? 0} yrs`,
    },
    {
      key: "isActive",
      label: "Status",
      render: (doc) => (
        <span
          className={`cs-badge ${
            doc.isActive !== false ? "cs-badge--success" : "cs-badge--danger"
          }`}
        >
          {doc.isActive !== false ? "Active" : "Inactive"}
        </span>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      render: (doc) => (
        <div className="cs-form-actions">
          <button
            type="button"
            className="cs-btn cs-btn--secondary cs-btn--sm"
            onClick={() => openEdit(doc)}
          >
            Edit
          </button>
          <button
            type="button"
            className="cs-btn cs-btn--ghost cs-btn--sm"
            onClick={() => handleToggleStatus(doc)}
          >
            {doc.isActive !== false ? "Deactivate" : "Activate"}
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="cs-stack">
      <PageHeader
        eyebrow="ADMINISTRATION · MEDICAL STAFF"
        title="Doctor Management"
        subtitle="Register hospital physicians, assign clinical departments, and manage active clinical portal access."
        actions={
          <div className="cs-form-actions">
            <button
              type="button"
              className="cs-btn cs-btn--secondary"
              onClick={loadDoctors}
              disabled={loading}
            >
              <RefreshIcon size={16} />
              <span>{loading ? "Refreshing..." : "Refresh"}</span>
            </button>
            <button
              type="button"
              className="cs-btn cs-btn--primary"
              onClick={openCreate}
            >
              <PlusIcon size={16} />
              <span>Add Doctor</span>
            </button>
          </div>
        }
      />

      {error && (
        <AlertBox tone="danger" message={error} onDismiss={() => setError("")} />
      )}
      {success && (
        <AlertBox tone="success" message={success} onDismiss={() => setSuccess("")} />
      )}

      <section className="cs-stats-grid cs-stats-grid--3">
        <StatCard
          title="Registered Doctors"
          value={doctors.length}
          caption="CareSync clinical roster"
          icon={<StethoscopeIcon size={18} />}
          tone="blue"
        />
        <StatCard
          title="Active Doctors"
          value={activeDoctorsCount}
          caption={`${doctors.length - activeDoctorsCount} inactive`}
          icon={<CheckCircleIcon size={18} />}
          tone="green"
        />
        <StatCard
          title="Departments Covered"
          value={coveredDepartmentsCount}
          caption={`Out of ${departments.length} departments`}
          icon={<BuildingIcon size={18} />}
          tone="teal"
        />
      </section>

      <section className="cs-panel">
        <div className="cs-toolbar">
          <div className="cs-search-wrap">
            <SearchIcon size={16} />
            <input
              type="search"
              className="cs-input"
              placeholder="Search code, doctor name, email, specialization, or department..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="cs-filter-pills">
            {["All", "Active", "Inactive"].map((status) => (
              <button
                key={status}
                type="button"
                className={`cs-filter-pill ${
                  statusFilter === status ? "is-active" : ""
                }`}
                onClick={() => setStatusFilter(status)}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        <DataTable
          columns={columns}
          rows={filteredDoctors}
          loading={loading}
          loadingText="Loading doctors..."
          emptyTitle="No matching doctors"
          emptyMessage="Adjust your search or register a new CareSync doctor."
        />
      </section>

      <Modal
        open={Boolean(modalForm)}
        onClose={() => {
          setModalError("");
          setModalForm(null);
        }}
        title={
          modalForm?.mode === "edit"
            ? `Edit Doctor · ${modalForm.name}`
            : "Add Doctor"
        }
      >
        {modalForm && (
          <form className="cs-form" onSubmit={handleSave}>
            {modalError && (
              <AlertBox
                tone="danger"
                message={modalError}
                onDismiss={() => setModalError("")}
              />
            )}
            <div className="cs-form-grid">
              <div className="cs-field">
                <label>Full Name *</label>
                <input
                  className="cs-input"
                  value={modalForm.name}
                  onChange={(e) =>
                    setModalForm((p) => ({ ...p, name: e.target.value }))
                  }
                  placeholder="Dr. Full Name"
                  required
                />
              </div>
              <div className="cs-field">
                <label>Email Address *</label>
                <input
                  type="email"
                  className="cs-input"
                  value={modalForm.email}
                  onChange={(e) =>
                    setModalForm((p) => ({ ...p, email: e.target.value }))
                  }
                  required
                />
              </div>
              <div className="cs-field">
                <label>Doctor Code (optional)</label>
                <input
                  className="cs-input"
                  value={modalForm.doctorCode}
                  onChange={(e) =>
                    setModalForm((p) => ({ ...p, doctorCode: e.target.value }))
                  }
                  placeholder="DOC-013"
                />
              </div>
              <div className="cs-field">
                <label>Specialization *</label>
                <input
                  className="cs-input"
                  value={modalForm.specialization}
                  onChange={(e) =>
                    setModalForm((p) => ({ ...p, specialization: e.target.value }))
                  }
                  placeholder="e.g. Cardiology"
                  required
                />
              </div>
              <div className="cs-field">
                <label>Department</label>
                <select
                  className="cs-select"
                  value={modalForm.departmentId}
                  onChange={(e) =>
                    setModalForm((p) => ({ ...p, departmentId: e.target.value }))
                  }
                >
                  <option value="">Unassigned</option>
                  {departments.map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.name} ({d.code})
                    </option>
                  ))}
                </select>
              </div>
              <div className="cs-field">
                <label>Qualification</label>
                <input
                  className="cs-input"
                  value={modalForm.qualification}
                  onChange={(e) =>
                    setModalForm((p) => ({ ...p, qualification: e.target.value }))
                  }
                  placeholder="MBBS, MD"
                />
              </div>
              <div className="cs-field">
                <label>Experience (Years)</label>
                <input
                  type="number"
                  min="0"
                  className="cs-input"
                  value={modalForm.experience}
                  onChange={(e) =>
                    setModalForm((p) => ({ ...p, experience: e.target.value }))
                  }
                />
              </div>
              <div className="cs-field">
                <label>Phone</label>
                <input
                  className="cs-input"
                  value={modalForm.phone}
                  onChange={(e) =>
                    setModalForm((p) => ({ ...p, phone: e.target.value }))
                  }
                />
              </div>
              <div className="cs-field">
                <label>Clinic Start Time (IST)</label>
                <input
                  type="time"
                  className="cs-input"
                  value={modalForm.availabilityStart}
                  onChange={(e) =>
                    setModalForm((p) => ({ ...p, availabilityStart: e.target.value }))
                  }
                  required
                />
              </div>
              <div className="cs-field">
                <label>Clinic End Time (IST)</label>
                <input
                  type="time"
                  className="cs-input"
                  value={modalForm.availabilityEnd}
                  onChange={(e) =>
                    setModalForm((p) => ({ ...p, availabilityEnd: e.target.value }))
                  }
                  required
                />
              </div>
              <div className="cs-field cs-field--full">
                <label>Working Days</label>
                <div className="cs-form-actions" style={{ flexWrap: "wrap", gap: 6 }}>
                  {[
                    { id: 0, label: "Sun" },
                    { id: 1, label: "Mon" },
                    { id: 2, label: "Tue" },
                    { id: 3, label: "Wed" },
                    { id: 4, label: "Thu" },
                    { id: 5, label: "Fri" },
                    { id: 6, label: "Sat" },
                  ].map((day) => {
                    const active = (modalForm.workingDays || []).includes(day.id);
                    return (
                      <button
                        key={day.id}
                        type="button"
                        className={`cs-btn cs-btn--sm ${
                          active ? "cs-btn--primary" : "cs-btn--secondary"
                        }`}
                        onClick={() =>
                          setModalForm((p) => {
                            const curr = p.workingDays || [];
                            const next = curr.includes(day.id)
                              ? curr.filter((d) => d !== day.id)
                              : [...curr, day.id].sort((a, b) => a - b);
                            return { ...p, workingDays: next };
                          })
                        }
                      >
                        {day.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              {modalForm.mode === "create" && (
                <div className="cs-field cs-field--full">
                  <label>Initial Password (minimum 8 characters) *</label>
                  <input
                    type="password"
                    minLength={8}
                    className="cs-input"
                    value={modalForm.password}
                    onChange={(e) =>
                      setModalForm((p) => ({ ...p, password: e.target.value }))
                    }
                    required
                  />
                </div>
              )}
            </div>
            <div className="cs-form-actions">
              <button
                type="button"
                className="cs-btn cs-btn--secondary"
                onClick={() => setModalForm(null)}
              >
                Cancel
              </button>
              <button type="submit" className="cs-btn cs-btn--primary" disabled={saving}>
                {saving ? "Saving..." : "Save Doctor"}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
