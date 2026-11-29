import { useCallback, useEffect, useState } from "react";
import PageHeader from "../../components/PageHeader";
import StatCard from "../../components/StatCard";
import AlertBox from "../../components/AlertBox";
import Modal from "../../components/Modal";
import ConfirmModal from "../../components/ConfirmModal";
import {
  BedIcon,
  BuildingIcon,
  PlusIcon,
  RefreshIcon,
} from "../../components/Icons";
import {
  createDepartment,
  createWard,
  deleteDepartment,
  deleteWard,
  getDepartments,
  getWards,
  updateDepartment,
  updateWard,
} from "../../services/careSyncApi";

const DEPT_CATEGORIES = ["Clinical", "Emergency", "Diagnostics", "Services", "Inpatient"];
const WARD_TYPES = ["General", "ICU", "Private", "Emergency"];

export default function DepartmentsWardsView() {
  const [departments, setDepartments] = useState([]);
  const [wards, setWards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [deptModal, setDeptModal] = useState(null);
  const [wardModal, setWardModal] = useState(null);
  const [modalError, setModalError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [deptList, wardList] = await Promise.all([
        getDepartments(true),
        getWards(true),
      ]);
      setDepartments(Array.isArray(deptList) ? deptList : []);
      setWards(Array.isArray(wardList) ? wardList : []);
    } catch (err) {
      setError(err.message || "Unable to load departments and wards.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getDepartments(true), getWards(true)])
      .then(([deptList, wardList]) => {
        if (cancelled) return;
        setDepartments(Array.isArray(deptList) ? deptList : []);
        setWards(Array.isArray(wardList) ? wardList : []);
        setError("");
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || "Unable to load departments and wards.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const openNewDept = () => {
    setModalError("");
    setDeptModal({
      mode: "create",
      code: "",
      name: "",
      category: "Clinical",
      floor: "Ground Floor",
      roomCode: "",
      description: "",
      directionsText: "",
      accessible: true,
    });
  };

  const openEditDept = (dept) => {
    setModalError("");
    setDeptModal({
      mode: "edit",
      _id: dept._id,
      code: dept.code || "",
      name: dept.name || "",
      category: dept.category || "Clinical",
      floor: dept.floor || "Ground Floor",
      roomCode: dept.roomCode || "",
      description: dept.description || "",
      directionsText: Array.isArray(dept.directions)
        ? dept.directions.join("\n")
        : "",
      accessible: dept.accessible !== false,
    });
  };

  const openNewWard = () => {
    setModalError("");
    setWardModal({
      mode: "create",
      wardCode: "",
      name: "",
      wardType: "General",
      departmentId: departments[0]?._id || "",
      floor: "First Floor",
      capacity: "10",
    });
  };

  const openEditWard = (ward) => {
    setModalError("");
    setWardModal({
      mode: "edit",
      _id: ward._id,
      wardCode: ward.wardCode || "",
      name: ward.name || "",
      wardType: ward.wardType || "General",
      departmentId: ward.departmentId?._id || ward.departmentId || "",
      floor: ward.floor || "First Floor",
      capacity: String(ward.capacity ?? 0),
    });
  };

  const saveDepartment = async (event) => {
    event.preventDefault();
    if (!deptModal) return;
    setSaving(true);
    setModalError("");
    setError("");
    setSuccess("");
    try {
      const payload = {
        code: deptModal.code.trim().toUpperCase(),
        name: deptModal.name.trim(),
        category: deptModal.category,
        floor: deptModal.floor.trim(),
        roomCode: deptModal.roomCode.trim(),
        description: deptModal.description.trim(),
        accessible: Boolean(deptModal.accessible),
        directions: deptModal.directionsText
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean),
      };
      if (deptModal.mode === "create") {
        await createDepartment(payload);
        setSuccess(`Department "${payload.name}" created.`);
      } else {
        await updateDepartment(deptModal._id, payload);
        setSuccess(`Department "${payload.name}" updated.`);
      }
      setDeptModal(null);
      await loadData();
    } catch (err) {
      setModalError(err.message || "Unable to save department.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDepartment = (dept) => {
    setConfirmDelete({ kind: "department", item: dept });
  };

  const saveWard = async (event) => {
    event.preventDefault();
    if (!wardModal) return;
    setSaving(true);
    setModalError("");
    setError("");
    setSuccess("");
    try {
      const payload = {
        wardCode: wardModal.wardCode.trim().toUpperCase(),
        name: wardModal.name.trim(),
        wardType: wardModal.wardType,
        departmentId: wardModal.departmentId || null,
        floor: wardModal.floor.trim(),
        capacity: Number(wardModal.capacity || 0),
      };
      if (wardModal.mode === "create") {
        await createWard(payload);
        setSuccess(`Ward "${payload.name}" created.`);
      } else {
        await updateWard(wardModal._id, payload);
        setSuccess(`Ward "${payload.name}" updated.`);
      }
      setWardModal(null);
      await loadData();
    } catch (err) {
      setModalError(err.message || "Unable to save ward.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteWard = (ward) => {
    setConfirmDelete({ kind: "ward", item: ward });
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    setError("");
    setSuccess("");
    try {
      if (confirmDelete.kind === "department") {
        await deleteDepartment(confirmDelete.item._id);
        setSuccess(`Removed department "${confirmDelete.item.name}".`);
      } else {
        await deleteWard(confirmDelete.item._id);
        setSuccess(`Removed ward "${confirmDelete.item.name}".`);
      }
      setConfirmDelete(null);
      await loadData();
    } catch (err) {
      setConfirmDelete(null);
      setError(
        err.message ||
          `Unable to remove ${
            confirmDelete.kind === "department" ? "department" : "ward"
          }.`
      );
    } finally {
      setDeleting(false);
    }
  };

  const activeDepartments = departments.filter((d) => d.isActive !== false);
  const activeWards = wards.filter((w) => w.isActive !== false);

  return (
    <div className="cs-stack">
      <PageHeader
        eyebrow="ADMINISTRATION · INFRASTRUCTURE"
        title="Departments & Wards"
        subtitle="Configure hospital clinical departments, indoor navigation directions, and inpatient ward capacities."
        actions={
          <div className="cs-form-actions">
            <button
              type="button"
              className="cs-btn cs-btn--secondary"
              onClick={loadData}
              disabled={loading}
            >
              <RefreshIcon size={16} />
              <span>{loading ? "Refreshing..." : "Refresh"}</span>
            </button>
            <button
              type="button"
              className="cs-btn cs-btn--secondary"
              onClick={openNewWard}
            >
              <PlusIcon size={16} />
              <span>Add Ward</span>
            </button>
            <button
              type="button"
              className="cs-btn cs-btn--primary"
              onClick={openNewDept}
            >
              <PlusIcon size={16} />
              <span>Add Department</span>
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

      <section className="cs-stats-grid">
        <StatCard
          title="Active Departments"
          value={activeDepartments.length}
          caption={`${departments.length} total configured`}
          icon={<BuildingIcon size={18} />}
          tone="teal"
        />
        <StatCard
          title="Active Wards"
          value={activeWards.length}
          caption={`${wards.length} total configured`}
          icon={<BedIcon size={18} />}
          tone="blue"
        />
        <StatCard
          title="Registered Ward Beds"
          value={wards.reduce((sum, w) => sum + (w.registeredBeds || 0), 0)}
          caption="Linked across active wards"
          icon={<BedIcon size={18} />}
          tone="green"
        />
      </section>

      <div className="cs-grid-2">
        <section className="cs-panel">
          <div className="cs-panel__header">
            <div>
              <h2>Hospital Departments ({departments.length})</h2>
              <p>Powers Indoor Navigation and doctor assignments.</p>
            </div>
          </div>

          {loading ? (
            <p className="cs-muted">Loading departments...</p>
          ) : departments.length === 0 ? (
            <div className="cs-empty-state">
              <strong>No departments found</strong>
              <p>Add a department to configure locations and navigation.</p>
            </div>
          ) : (
            <div className="cs-stack">
              {departments.map((dept) => (
                <article key={dept._id} className="cs-list-card">
                  <div className="cs-list-card__top">
                    <div>
                      <span className="cs-eyebrow">{dept.code}</span>
                      <strong>{dept.name}</strong>
                      <p className="cs-muted">
                        {dept.category} · {dept.floor}
                        {dept.roomCode ? ` · Room ${dept.roomCode}` : ""}
                      </p>
                    </div>
                    <span
                      className={`cs-badge ${
                        dept.isActive !== false ? "cs-badge--success" : "cs-badge--neutral"
                      }`}
                    >
                      {dept.isActive !== false ? "Active" : "Inactive"}
                    </span>
                  </div>
                  {dept.description && <p>{dept.description}</p>}
                  <div className="cs-form-actions" style={{ marginTop: 10 }}>
                    <button
                      type="button"
                      className="cs-btn cs-btn--secondary cs-btn--sm"
                      onClick={() => openEditDept(dept)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="cs-btn cs-btn--danger cs-btn--sm"
                      onClick={() => handleDeleteDepartment(dept)}
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="cs-panel">
          <div className="cs-panel__header">
            <div>
              <h2>Inpatient Wards ({wards.length})</h2>
              <p>Real-time bed capacity and occupancy summary per ward.</p>
            </div>
          </div>

          {loading ? (
            <p className="cs-muted">Loading wards...</p>
          ) : wards.length === 0 ? (
            <div className="cs-empty-state">
              <strong>No wards configured</strong>
              <p>Add wards to organize ICU, General, Private, and Emergency beds.</p>
            </div>
          ) : (
            <div className="cs-stack">
              {wards.map((ward) => (
                <article key={ward._id} className="cs-list-card">
                  <div className="cs-list-card__top">
                    <div>
                      <span className="cs-eyebrow">{ward.wardCode}</span>
                      <strong>{ward.name}</strong>
                      <p className="cs-muted">
                        {ward.wardType} · {ward.floor}
                        {ward.departmentId?.name ? ` · ${ward.departmentId.name}` : ""}
                      </p>
                    </div>
                    <span className="cs-badge cs-badge--info">
                      {ward.availableBeds ?? 0} / {ward.registeredBeds ?? 0} free
                    </span>
                  </div>
                  <p className="cs-muted">
                    Capacity target: {ward.capacity ?? 0} · Occupied:{" "}
                    {ward.occupiedBeds ?? 0}
                  </p>
                  <div className="cs-form-actions" style={{ marginTop: 10 }}>
                    <button
                      type="button"
                      className="cs-btn cs-btn--secondary cs-btn--sm"
                      onClick={() => openEditWard(ward)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="cs-btn cs-btn--danger cs-btn--sm"
                      onClick={() => handleDeleteWard(ward)}
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      <Modal
        open={Boolean(deptModal)}
        onClose={() => {
          setDeptModal(null);
          setModalError("");
        }}
        title={deptModal?.mode === "edit" ? "Edit Department" : "Add Department"}
      >
        {deptModal && (
          <form className="cs-form" onSubmit={saveDepartment}>
            {modalError && (
              <AlertBox
                tone="danger"
                message={modalError}
                onDismiss={() => setModalError("")}
              />
            )}
            <div className="cs-form-grid">
              <div className="cs-field">
                <label>Department Code *</label>
                <input
                  className="cs-input"
                  value={deptModal.code}
                  onChange={(e) =>
                    setDeptModal((p) => ({ ...p, code: e.target.value }))
                  }
                  placeholder="CARD"
                  required
                />
              </div>
              <div className="cs-field">
                <label>Department Name *</label>
                <input
                  className="cs-input"
                  value={deptModal.name}
                  onChange={(e) =>
                    setDeptModal((p) => ({ ...p, name: e.target.value }))
                  }
                  required
                />
              </div>
              <div className="cs-field">
                <label>Category</label>
                <select
                  className="cs-select"
                  value={deptModal.category}
                  onChange={(e) =>
                    setDeptModal((p) => ({ ...p, category: e.target.value }))
                  }
                >
                  {DEPT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="cs-field">
                <label>Floor</label>
                <input
                  className="cs-input"
                  value={deptModal.floor}
                  onChange={(e) =>
                    setDeptModal((p) => ({ ...p, floor: e.target.value }))
                  }
                />
              </div>
              <div className="cs-field">
                <label>Room / Wing Code</label>
                <input
                  className="cs-input"
                  value={deptModal.roomCode}
                  onChange={(e) =>
                    setDeptModal((p) => ({ ...p, roomCode: e.target.value }))
                  }
                />
              </div>
              <div className="cs-field" style={{ justifyContent: "center" }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={deptModal.accessible}
                    onChange={(e) =>
                      setDeptModal((p) => ({ ...p, accessible: e.target.checked }))
                    }
                  />
                  <span>Wheelchair Accessible</span>
                </label>
              </div>
              <div className="cs-field cs-field--full">
                <label>Description</label>
                <input
                  className="cs-input"
                  value={deptModal.description}
                  onChange={(e) =>
                    setDeptModal((p) => ({ ...p, description: e.target.value }))
                  }
                />
              </div>
              <div className="cs-field cs-field--full">
                <label>Indoor Directions (one step per line)</label>
                <textarea
                  rows={3}
                  className="cs-textarea"
                  value={deptModal.directionsText}
                  onChange={(e) =>
                    setDeptModal((p) => ({ ...p, directionsText: e.target.value }))
                  }
                />
              </div>
            </div>
            <div className="cs-form-actions">
              <button
                type="button"
                className="cs-btn cs-btn--secondary"
                onClick={() => setDeptModal(null)}
              >
                Cancel
              </button>
              <button type="submit" className="cs-btn cs-btn--primary" disabled={saving}>
                {saving ? "Saving..." : "Save Department"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={Boolean(wardModal)}
        onClose={() => {
          setWardModal(null);
          setModalError("");
        }}
        title={wardModal?.mode === "edit" ? "Edit Ward" : "Add Ward"}
      >
        {wardModal && (
          <form className="cs-form" onSubmit={saveWard}>
            {modalError && (
              <AlertBox
                tone="danger"
                message={modalError}
                onDismiss={() => setModalError("")}
              />
            )}
            <div className="cs-form-grid">
              <div className="cs-field">
                <label>Ward Code *</label>
                <input
                  className="cs-input"
                  value={wardModal.wardCode}
                  onChange={(e) =>
                    setWardModal((p) => ({ ...p, wardCode: e.target.value }))
                  }
                  placeholder="WRD-ICU-1"
                  required
                />
              </div>
              <div className="cs-field">
                <label>Ward Name *</label>
                <input
                  className="cs-input"
                  value={wardModal.name}
                  onChange={(e) =>
                    setWardModal((p) => ({ ...p, name: e.target.value }))
                  }
                  required
                />
              </div>
              <div className="cs-field">
                <label>Ward Type *</label>
                <select
                  className="cs-select"
                  value={wardModal.wardType}
                  onChange={(e) =>
                    setWardModal((p) => ({ ...p, wardType: e.target.value }))
                  }
                >
                  {WARD_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="cs-field">
                <label>Department</label>
                <select
                  className="cs-select"
                  value={wardModal.departmentId}
                  onChange={(e) =>
                    setWardModal((p) => ({ ...p, departmentId: e.target.value }))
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
                <label>Floor</label>
                <input
                  className="cs-input"
                  value={wardModal.floor}
                  onChange={(e) =>
                    setWardModal((p) => ({ ...p, floor: e.target.value }))
                  }
                />
              </div>
              <div className="cs-field">
                <label>Bed Capacity</label>
                <input
                  type="number"
                  min="0"
                  className="cs-input"
                  value={wardModal.capacity}
                  onChange={(e) =>
                    setWardModal((p) => ({ ...p, capacity: e.target.value }))
                  }
                />
              </div>
            </div>
            <div className="cs-form-actions">
              <button
                type="button"
                className="cs-btn cs-btn--secondary"
                onClick={() => setWardModal(null)}
              >
                Cancel
              </button>
              <button type="submit" className="cs-btn cs-btn--primary" disabled={saving}>
                {saving ? "Saving..." : "Save Ward"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmModal
        open={Boolean(confirmDelete)}
        onClose={() => {
          if (!deleting) setConfirmDelete(null);
        }}
        onConfirm={handleConfirmDelete}
        title={
          confirmDelete?.kind === "department"
            ? "Remove Department"
            : "Remove Ward"
        }
        message={
          confirmDelete?.kind === "department"
            ? `Remove department ${confirmDelete.item.name} (${confirmDelete.item.code})?`
            : confirmDelete
            ? `Remove ward ${confirmDelete.item.name} (${confirmDelete.item.wardCode})?`
            : ""
        }
        confirmLabel={
          confirmDelete?.kind === "department"
            ? "Remove Department"
            : "Remove Ward"
        }
        loading={deleting}
      />
    </div>
  );
}
