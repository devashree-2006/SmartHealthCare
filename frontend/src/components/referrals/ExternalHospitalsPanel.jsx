import { useCallback, useEffect, useState } from "react";
import AlertBox from "../AlertBox";
import Modal from "../Modal";
import ConfirmModal from "../ConfirmModal";
import StatCard from "../StatCard";
import {
  BedIcon,
  BuildingIcon,
  CheckCircleIcon,
  ClockIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
} from "../Icons";
import {
  BED_CATEGORIES,
  createHospital,
  deleteHospital,
  getHospitals,
  toggleHospitalStatus,
  updateHospital,
  upsertHospitalAvailability,
} from "../../services/hospitalReferralApi";

const emptyHospitalForm = {
  hospitalCode: "",
  name: "",
  address: "",
  location: "",
  distanceKm: "",
  lat: "",
  lng: "",
  contactNumber: "",
  contactEmail: "",
  departments: "",
  providerType: "manual",
  endpointUrl: "",
};

const emptyBedForm = {
  category: "General Ward",
  totalBeds: 0,
  occupiedBeds: 0,
  verificationStatus: "Verified",
  notes: "",
};

export default function ExternalHospitalsPanel({ role = "admin" }) {
  const isAdmin = role === "admin";
  const canUpdateBeds = role === "admin" || role === "staff";

  const [hospitals, setHospitals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [error, setError] = useState("");
  const [modalError, setModalError] = useState("");
  const [success, setSuccess] = useState("");
  const [confirmDeleteHospital, setConfirmDeleteHospital] = useState(null);
  const [deletingHospital, setDeletingHospital] = useState(false);

  const [showHospitalModal, setShowHospitalModal] = useState(false);
  const [editingHospital, setEditingHospital] = useState(null);
  const [hospitalForm, setHospitalForm] = useState(emptyHospitalForm);
  const [savingHospital, setSavingHospital] = useState(false);

  const [bedModalHospital, setBedModalHospital] = useState(null);
  const [bedForm, setBedForm] = useState(emptyBedForm);
  const [savingBeds, setSavingBeds] = useState(false);

  const loadHospitals = useCallback(async () => {
    try {
      setError("");
      const data = await getHospitals(true);
      setHospitals(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Unable to load hospitals.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      try {
        const data = await getHospitals(true);
        if (!cancelled) setHospitals(Array.isArray(data) ? data : []);
      } catch (err) {
        if (!cancelled) setError(err.message || "Unable to load hospitals.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    init();
    return () => {
      cancelled = true;
    };
  }, []);

  const openAddHospital = () => {
    setEditingHospital(null);
    setHospitalForm(emptyHospitalForm);
    setError("");
    setModalError("");
    setSuccess("");
    setShowHospitalModal(true);
  };

  const openEditHospital = (hospital) => {
    setEditingHospital(hospital);
    setHospitalForm({
      hospitalCode: hospital.hospitalCode || "",
      name: hospital.name || "",
      address: hospital.address || "",
      location: hospital.location || "",
      distanceKm:
        hospital.distanceKm !== null && hospital.distanceKm !== undefined
          ? String(hospital.distanceKm)
          : "",
      lat:
        hospital.coordinates?.lat !== null &&
        hospital.coordinates?.lat !== undefined
          ? String(hospital.coordinates.lat)
          : "",
      lng:
        hospital.coordinates?.lng !== null &&
        hospital.coordinates?.lng !== undefined
          ? String(hospital.coordinates.lng)
          : "",
      contactNumber: hospital.contactNumber || "",
      contactEmail: hospital.contactEmail || "",
      departments: (hospital.departments || []).join(", "),
      providerType: hospital.apiIntegration?.providerType || "manual",
      endpointUrl: hospital.apiIntegration?.endpointUrl || "",
    });
    setError("");
    setModalError("");
    setSuccess("");
    setShowHospitalModal(true);
  };

  const handleSaveHospital = async (event) => {
    event.preventDefault();
    setSavingHospital(true);
    setModalError("");
    setError("");
    setSuccess("");

    const payload = {
      hospitalCode: hospitalForm.hospitalCode,
      name: hospitalForm.name,
      address: hospitalForm.address,
      location: hospitalForm.location,
      distanceKm:
        hospitalForm.distanceKm === "" ? null : Number(hospitalForm.distanceKm),
      coordinates: {
        lat: hospitalForm.lat === "" ? null : Number(hospitalForm.lat),
        lng: hospitalForm.lng === "" ? null : Number(hospitalForm.lng),
      },
      contactNumber: hospitalForm.contactNumber,
      contactEmail: hospitalForm.contactEmail,
      departments: hospitalForm.departments,
      apiIntegration: {
        enabled: hospitalForm.providerType === "external_api",
        providerType: hospitalForm.providerType,
        endpointUrl: hospitalForm.endpointUrl,
      },
    };

    try {
      if (editingHospital) {
        await updateHospital(editingHospital._id, payload);
        setSuccess(`Updated hospital "${hospitalForm.name}".`);
      } else {
        await createHospital(payload);
        setSuccess(`Registered hospital "${hospitalForm.name}".`);
      }
      setShowHospitalModal(false);
      await loadHospitals();
    } catch (err) {
      setModalError(err.message || "Unable to save hospital.");
    } finally {
      setSavingHospital(false);
    }
  };

  const handleToggleStatus = async (hospital) => {
    setError("");
    setSuccess("");
    try {
      await toggleHospitalStatus(hospital._id, !hospital.isActive);
      setSuccess(
        `${hospital.name} ${hospital.isActive ? "deactivated" : "activated"}.`
      );
      await loadHospitals();
    } catch (err) {
      setError(err.message || "Unable to update hospital status.");
    }
  };

  const handleDeleteHospital = (hospital) => {
    setConfirmDeleteHospital(hospital);
  };

  const confirmRemoveHospital = async () => {
    if (!confirmDeleteHospital) return;
    setDeletingHospital(true);
    setError("");
    setSuccess("");
    try {
      await deleteHospital(confirmDeleteHospital._id);
      setSuccess(`${confirmDeleteHospital.name} removed from the network.`);
      setConfirmDeleteHospital(null);
      await loadHospitals();
    } catch (err) {
      setConfirmDeleteHospital(null);
      setError(err.message || "Unable to delete hospital.");
    } finally {
      setDeletingHospital(false);
    }
  };

  const openBedModal = (hospital, category = "General Ward") => {
    const existing = (hospital.bedAvailability || []).find(
      (item) => item.category === category
    );
    setBedModalHospital(hospital);
    setBedForm({
      category,
      totalBeds: existing?.totalBeds ?? 0,
      occupiedBeds: existing?.occupiedBeds ?? 0,
      verificationStatus: existing?.verificationStatus || "Verified",
      notes: existing?.notes || "",
    });
    setModalError("");
    setError("");
    setSuccess("");
  };

  const handleCategoryChangeInModal = (category) => {
    const existing = (bedModalHospital?.bedAvailability || []).find(
      (item) => item.category === category
    );
    setBedForm({
      category,
      totalBeds: existing?.totalBeds ?? 0,
      occupiedBeds: existing?.occupiedBeds ?? 0,
      verificationStatus: existing?.verificationStatus || "Verified",
      notes: existing?.notes || "",
    });
  };

  const computedAvailable = Math.max(
    0,
    Number(bedForm.totalBeds || 0) - Number(bedForm.occupiedBeds || 0)
  );
  const bedCapacityInvalid =
    Number(bedForm.totalBeds) < 0 ||
    Number(bedForm.occupiedBeds) < 0 ||
    Number(bedForm.occupiedBeds) > Number(bedForm.totalBeds);

  const handleSaveBeds = async (event) => {
    event.preventDefault();
    if (bedCapacityInvalid || !bedModalHospital) return;

    setSavingBeds(true);
    setModalError("");
    setError("");
    setSuccess("");
    try {
      await upsertHospitalAvailability(bedModalHospital._id, {
        category: bedForm.category,
        totalBeds: Number(bedForm.totalBeds),
        occupiedBeds: Number(bedForm.occupiedBeds),
        verificationStatus: bedForm.verificationStatus,
        notes: bedForm.notes,
      });
      setSuccess(
        `Updated ${bedModalHospital.name} (${bedForm.category}) availability.`
      );
      setBedModalHospital(null);
      await loadHospitals();
    } catch (err) {
      setModalError(err.message || "Unable to update bed availability.");
    } finally {
      setSavingBeds(false);
    }
  };

  const externalHospitals = hospitals.filter((h) => !h.isInternal);
  const activeExternal = externalHospitals.filter((h) => h.isActive);
  const totalReportedExternalAvailable = activeExternal.reduce(
    (sum, h) => sum + (h.availableBeds || 0),
    0
  );

  const filtered = hospitals.filter((hospital) => {
    const matchesStatus =
      statusFilter === "All" ||
      (statusFilter === "Active" ? hospital.isActive : !hospital.isActive);
    const query = search.toLowerCase().trim();
    const matchesSearch =
      !query ||
      hospital.name.toLowerCase().includes(query) ||
      hospital.location.toLowerCase().includes(query) ||
      hospital.hospitalCode.toLowerCase().includes(query) ||
      (hospital.departments || []).some((d) => d.toLowerCase().includes(query));

    return matchesStatus && matchesSearch;
  });

  return (
    <div>
      <section className="cs-stats-grid cs-stats-grid--3">
        <StatCard
          title="Network Hospitals"
          value={hospitals.length}
          caption="Includes CareSync Main & partners"
          icon={<BuildingIcon size={19} />}
          tone="teal"
        />
        <StatCard
          title="Active External Partners"
          value={activeExternal.length}
          caption={`${externalHospitals.length} total registered`}
          icon={<CheckCircleIcon size={19} />}
          tone="green"
        />
        <StatCard
          title="Reported External Beds"
          value={totalReportedExternalAvailable}
          caption="Manual / partner updates (unconfirmed)"
          icon={<BedIcon size={19} />}
          tone="blue"
        />
      </section>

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

      <section className="cs-panel">
        <div className="cs-panel__header">
          <div>
            <h2>Hospital Network &amp; External Bed Availability</h2>
            <p>
              CareSync Main Hospital uses live internal bed inventory; external
              hospitals display last-updated reported counts.
            </p>
          </div>

          <div className="cs-form-actions">
            <button
              type="button"
              className="cs-btn cs-btn--secondary cs-btn--sm"
              onClick={loadHospitals}
            >
              <RefreshIcon size={14} />
              <span>Refresh</span>
            </button>
            {isAdmin && (
              <button
                type="button"
                className="cs-btn cs-btn--primary cs-btn--sm"
                onClick={openAddHospital}
              >
                <PlusIcon size={14} />
                <span>Add Hospital</span>
              </button>
            )}
          </div>
        </div>

        <div className="cs-toolbar">
          <div className="cs-search-box">
            <SearchIcon size={16} />
            <input
              type="search"
              placeholder="Search hospital name, code, city, or department..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <div className="cs-filter-pills">
            {["All", "Active", "Inactive"].map((item) => (
              <button
                key={item}
                type="button"
                className={`cs-filter-pill ${
                  statusFilter === item ? "is-active" : ""
                }`}
                onClick={() => setStatusFilter(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="cs-empty-state">Loading hospital network...</div>
        ) : filtered.length === 0 ? (
          <div className="cs-empty-state">
            <div className="cs-empty-state__icon">
              <BuildingIcon size={22} />
            </div>
            <h3>No hospitals match your filter</h3>
            <p>Register a partner hospital or clear your search filters.</p>
          </div>
        ) : (
          <div className="cs-stack">
            {filtered.map((hospital) => (
              <article
                key={hospital._id}
                className="cs-panel"
                style={{ marginBottom: 0, padding: "18px 20px" }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    flexWrap: "wrap",
                    gap: 12,
                    marginBottom: 14,
                  }}
                >
                  <div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 8,
                        marginBottom: 4,
                      }}
                    >
                      <h3 style={{ fontSize: 16 }}>{hospital.name}</h3>
                      <span className="cs-badge cs-badge--neutral">
                        {hospital.hospitalCode}
                      </span>
                      {hospital.isInternal ? (
                        <span className="cs-badge cs-badge--primary">
                          CareSync Live Network Hub
                        </span>
                      ) : (
                        <span
                          className={`cs-badge ${
                            hospital.isActive
                              ? "cs-badge--success"
                              : "cs-badge--danger"
                          }`}
                        >
                          {hospital.isActive ? "Active Partner" : "Inactive"}
                        </span>
                      )}
                      {hospital.distanceFromMainKm !== null &&
                        !hospital.isInternal && (
                          <span className="cs-badge cs-badge--info">
                            {hospital.distanceFromMainKm} km away
                          </span>
                        )}
                    </div>
                    <p style={{ fontSize: 13, color: "var(--cs-text-secondary)" }}>
                      {hospital.address} · {hospital.location} · Tel:{" "}
                      {hospital.contactNumber}
                    </p>
                    {hospital.departments?.length > 0 && (
                      <p
                        style={{
                          fontSize: 12,
                          color: "var(--cs-text-muted)",
                          marginTop: 4,
                        }}
                      >
                        Departments: {hospital.departments.join(", ")}
                      </p>
                    )}
                  </div>

                  <div className="cs-form-actions">
                    {!hospital.isInternal && canUpdateBeds && hospital.isActive && (
                      <button
                        type="button"
                        className="cs-btn cs-btn--primary cs-btn--sm"
                        onClick={() => openBedModal(hospital)}
                      >
                        Update Bed Availability
                      </button>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        className="cs-btn cs-btn--soft cs-btn--sm"
                        onClick={() => openEditHospital(hospital)}
                      >
                        Edit
                      </button>
                    )}
                    {isAdmin && !hospital.isInternal && (
                      <>
                        <button
                          type="button"
                          className="cs-btn cs-btn--secondary cs-btn--sm"
                          onClick={() => handleToggleStatus(hospital)}
                        >
                          {hospital.isActive ? "Deactivate" : "Activate"}
                        </button>
                        <button
                          type="button"
                          className="cs-btn cs-btn--danger cs-btn--sm"
                          onClick={() => handleDeleteHospital(hospital)}
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {hospital.bedAvailability?.length > 0 ? (
                  <div className="cs-grid-auto">
                    {hospital.bedAvailability.map((cat) => (
                      <div
                        key={cat.category}
                        className="cs-metric-tile"
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: 6,
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: 8,
                          }}
                        >
                          <span>{cat.category}</span>
                          <span
                            className={`cs-badge ${
                              cat.effectiveVerificationStatus === "Verified"
                                ? "cs-badge--success"
                                : "cs-badge--warning"
                            }`}
                          >
                            {cat.effectiveVerificationStatus}
                          </span>
                        </div>
                        <strong style={{ fontSize: 18 }}>
                          {cat.availableBeds} / {cat.totalBeds} available
                        </strong>
                        <small style={{ color: "var(--cs-text-muted)", fontSize: 11 }}>
                          Occupied: {cat.occupiedBeds} · {cat.dataSource}
                        </small>
                        <small
                          style={{
                            color: "var(--cs-text-muted)",
                            fontSize: 11,
                            display: "flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                        >
                          <ClockIcon size={12} />
                          Updated:{" "}
                          {cat.lastUpdatedAt
                            ? new Date(cat.lastUpdatedAt).toLocaleString("en-IN")
                            : "Unknown"}
                        </small>
                        {!hospital.isInternal &&
                          canUpdateBeds &&
                          hospital.isActive && (
                            <button
                              type="button"
                              className="cs-btn cs-btn--ghost cs-btn--sm"
                              style={{ alignSelf: "flex-start", paddingLeft: 0 }}
                              onClick={() => openBedModal(hospital, cat.category)}
                            >
                              Update {cat.category} →
                            </button>
                          )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <AlertBox
                    tone="warning"
                    message="No bed availability categories reported yet for this external hospital."
                    actionLabel={
                      canUpdateBeds && hospital.isActive
                        ? "Report Availability"
                        : undefined
                    }
                    onAction={
                      canUpdateBeds && hospital.isActive
                        ? () => openBedModal(hospital)
                        : undefined
                    }
                  />
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <Modal
        open={showHospitalModal}
        onClose={() => {
          setShowHospitalModal(false);
          setModalError("");
        }}
        eyebrow="HOSPITAL NETWORK"
        title={
          editingHospital
            ? `Edit ${editingHospital.name}`
            : "Register External Partner Hospital"
        }
        size="lg"
      >
        <form className="cs-form" onSubmit={handleSaveHospital}>
          {modalError && (
            <AlertBox
              tone="danger"
              message={modalError}
              onDismiss={() => setModalError("")}
            />
          )}
          <div className="cs-form-grid">
            <div className="cs-field">
              <label htmlFor="hosp-name">Hospital Name *</label>
              <input
                id="hosp-name"
                className="cs-input"
                required
                value={hospitalForm.name}
                onChange={(e) =>
                  setHospitalForm({ ...hospitalForm, name: e.target.value })
                }
                placeholder="e.g. City Care Multispeciality Hospital"
              />
            </div>

            <div className="cs-field">
              <label htmlFor="hosp-code">Hospital Code</label>
              <input
                id="hosp-code"
                className="cs-input"
                disabled={Boolean(editingHospital)}
                value={hospitalForm.hospitalCode}
                onChange={(e) =>
                  setHospitalForm({
                    ...hospitalForm,
                    hospitalCode: e.target.value.toUpperCase(),
                  })
                }
                placeholder="Auto-generated if blank"
              />
            </div>

            <div className="cs-field">
              <label htmlFor="hosp-location">Location / City *</label>
              <input
                id="hosp-location"
                className="cs-input"
                required
                value={hospitalForm.location}
                onChange={(e) =>
                  setHospitalForm({ ...hospitalForm, location: e.target.value })
                }
                placeholder="e.g. Belagavi"
              />
            </div>

            <div className="cs-field">
              <label htmlFor="hosp-contact">Contact Number *</label>
              <input
                id="hosp-contact"
                className="cs-input"
                required
                value={hospitalForm.contactNumber}
                onChange={(e) =>
                  setHospitalForm({
                    ...hospitalForm,
                    contactNumber: e.target.value,
                  })
                }
                placeholder="+91 98765 00000"
              />
            </div>

            <div className="cs-field cs-field--full">
              <label htmlFor="hosp-address">Address *</label>
              <input
                id="hosp-address"
                className="cs-input"
                required
                value={hospitalForm.address}
                onChange={(e) =>
                  setHospitalForm({ ...hospitalForm, address: e.target.value })
                }
                placeholder="Street address, landmark"
              />
            </div>

            <div className="cs-field">
              <label htmlFor="hosp-email">Contact Email</label>
              <input
                id="hosp-email"
                className="cs-input"
                type="email"
                value={hospitalForm.contactEmail}
                onChange={(e) =>
                  setHospitalForm({
                    ...hospitalForm,
                    contactEmail: e.target.value,
                  })
                }
                placeholder="desk@hospital.org"
              />
            </div>

            <div className="cs-field">
              <label htmlFor="hosp-distance">Distance from CareSync (km)</label>
              <input
                id="hosp-distance"
                className="cs-input"
                type="number"
                min="0"
                step="0.1"
                value={hospitalForm.distanceKm}
                onChange={(e) =>
                  setHospitalForm({
                    ...hospitalForm,
                    distanceKm: e.target.value,
                  })
                }
                placeholder="e.g. 4.5"
              />
            </div>

            <div className="cs-field">
              <label htmlFor="hosp-lat">Latitude (optional)</label>
              <input
                id="hosp-lat"
                className="cs-input"
                type="number"
                step="any"
                value={hospitalForm.lat}
                onChange={(e) =>
                  setHospitalForm({ ...hospitalForm, lat: e.target.value })
                }
                placeholder="e.g. 15.8497"
              />
            </div>

            <div className="cs-field">
              <label htmlFor="hosp-lng">Longitude (optional)</label>
              <input
                id="hosp-lng"
                className="cs-input"
                type="number"
                step="any"
                value={hospitalForm.lng}
                onChange={(e) =>
                  setHospitalForm({ ...hospitalForm, lng: e.target.value })
                }
                placeholder="e.g. 74.4977"
              />
            </div>

            <div className="cs-field cs-field--full">
              <label htmlFor="hosp-depts">
                Available Departments (comma-separated)
              </label>
              <input
                id="hosp-depts"
                className="cs-input"
                value={hospitalForm.departments}
                onChange={(e) =>
                  setHospitalForm({
                    ...hospitalForm,
                    departments: e.target.value,
                  })
                }
                placeholder="Cardiology, ICU, Emergency, Orthopedics"
              />
            </div>

            <div className="cs-field">
              <label htmlFor="hosp-provider">Availability Source Mode</label>
              <select
                id="hosp-provider"
                className="cs-select"
                value={hospitalForm.providerType}
                onChange={(e) =>
                  setHospitalForm({
                    ...hospitalForm,
                    providerType: e.target.value,
                  })
                }
              >
                <option value="manual">Manual Admin/Staff Updates</option>
                <option value="partner_portal">Partner Portal Updates</option>
                <option value="external_api">Future External API Hook</option>
              </select>
            </div>

            <div className="cs-field">
              <label htmlFor="hosp-endpoint">
                External API Endpoint (optional)
              </label>
              <input
                id="hosp-endpoint"
                className="cs-input"
                value={hospitalForm.endpointUrl}
                onChange={(e) =>
                  setHospitalForm({
                    ...hospitalForm,
                    endpointUrl: e.target.value,
                  })
                }
                placeholder="https://partner-hospital.example/api/beds"
              />
            </div>
          </div>

          <div className="cs-modal__actions">
            <button
              type="button"
              className="cs-btn cs-btn--secondary"
              onClick={() => setShowHospitalModal(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="cs-btn cs-btn--primary"
              disabled={savingHospital}
            >
              {savingHospital
                ? "Saving..."
                : editingHospital
                ? "Save Hospital Changes"
                : "Register Hospital"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(bedModalHospital)}
        onClose={() => {
          setBedModalHospital(null);
          setModalError("");
        }}
        eyebrow="REPORTED AVAILABILITY UPDATE"
        title={
          bedModalHospital
            ? `Update Beds · ${bedModalHospital.name}`
            : "Update Beds"
        }
        size="sm"
      >
        <form className="cs-form" onSubmit={handleSaveBeds}>
          {modalError && (
            <AlertBox
              tone="danger"
              message={modalError}
              onDismiss={() => setModalError("")}
            />
          )}
          <AlertBox
            tone="info"
            message="Manual/partner updates represent reported availability only and are timestamped for staleness tracking."
          />

          <div className="cs-field">
            <label htmlFor="ext-bed-cat">Bed Category</label>
            <select
              id="ext-bed-cat"
              className="cs-select"
              value={bedForm.category}
              onChange={(e) => handleCategoryChangeInModal(e.target.value)}
            >
              {BED_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="cs-form-grid">
            <div className="cs-field">
              <label htmlFor="ext-bed-total">Total Beds *</label>
              <input
                id="ext-bed-total"
                className="cs-input"
                type="number"
                min="0"
                step="1"
                required
                value={bedForm.totalBeds}
                onChange={(e) =>
                  setBedForm({ ...bedForm, totalBeds: e.target.value })
                }
              />
            </div>

            <div className="cs-field">
              <label htmlFor="ext-bed-occ">Occupied Beds *</label>
              <input
                id="ext-bed-occ"
                className="cs-input"
                type="number"
                min="0"
                step="1"
                required
                value={bedForm.occupiedBeds}
                onChange={(e) =>
                  setBedForm({ ...bedForm, occupiedBeds: e.target.value })
                }
              />
            </div>
          </div>

          <div className="cs-metric-tile">
            <span>Calculated Available Beds</span>
            <strong
              style={{
                color: bedCapacityInvalid
                  ? "var(--cs-danger)"
                  : "var(--cs-primary)",
              }}
            >
              {bedCapacityInvalid
                ? "Invalid (Occupied > Total)"
                : `${computedAvailable} available`}
            </strong>
          </div>

          <div className="cs-field">
            <label htmlFor="ext-bed-verify">Verification Status</label>
            <select
              id="ext-bed-verify"
              className="cs-select"
              value={bedForm.verificationStatus}
              onChange={(e) =>
                setBedForm({ ...bedForm, verificationStatus: e.target.value })
              }
            >
              <option value="Verified">Verified</option>
              <option value="Pending Verification">Pending Verification</option>
              <option value="Stale">Stale</option>
            </select>
          </div>

          <div className="cs-field">
            <label htmlFor="ext-bed-notes">Update Notes (optional)</label>
            <input
              id="ext-bed-notes"
              className="cs-input"
              value={bedForm.notes}
              onChange={(e) =>
                setBedForm({ ...bedForm, notes: e.target.value })
              }
              placeholder="Confirmed via ward desk phone call"
            />
          </div>

          <div className="cs-modal__actions">
            <button
              type="button"
              className="cs-btn cs-btn--secondary"
              onClick={() => setBedModalHospital(null)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="cs-btn cs-btn--primary"
              disabled={savingBeds || bedCapacityInvalid}
            >
              {savingBeds ? "Updating..." : "Save Availability"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(confirmDeleteHospital)}
        onClose={() => {
          if (!deletingHospital) setConfirmDeleteHospital(null);
        }}
        onConfirm={confirmRemoveHospital}
        eyebrow="HOSPITAL NETWORK"
        title="Remove Partner Hospital"
        message={
          confirmDeleteHospital
            ? `Delete ${confirmDeleteHospital.name} from the CareSync network?`
            : ""
        }
        confirmLabel="Delete Hospital"
        loading={deletingHospital}
      />
    </div>
  );
}
