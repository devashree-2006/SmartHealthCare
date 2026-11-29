import { useCallback, useEffect, useState } from "react";
import AlertBox from "../AlertBox";
import Modal from "../Modal";
import StatCard from "../StatCard";
import {
  BedIcon,
  BuildingIcon,
  CheckCircleIcon,
  ClockIcon,
  MapPinIcon,
  PhoneIcon,
  SearchIcon,
} from "../Icons";
import {
  BED_CATEGORIES,
  createReferral,
  getReferralPatients,
  smartBedSearch,
} from "../../services/hospitalReferralApi";

export default function SmartBedSearchPanel({
  role = "patient",
  onReferralCreated,
}) {
  const canInitiateReferral = ["doctor", "staff", "admin"].includes(role);

  const [category, setCategory] = useState("General Ward");
  const [location, setLocation] = useState("");
  const [maxDistanceKm, setMaxDistanceKm] = useState("");
  const [minBeds, setMinBeds] = useState("1");
  const [onlyVerified, setOnlyVerified] = useState(false);
  const [forceAlternatives, setForceAlternatives] = useState(false);

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [patients, setPatients] = useState([]);
  const [referralTarget, setReferralTarget] = useState(null);
  const [referralForm, setReferralForm] = useState({
    patientId: "",
    requiredBedCategory: "General Ward",
    clinicalPriority: "Urgent",
    referralReason: "",
  });
  const [submittingReferral, setSubmittingReferral] = useState(false);

  const runSearch = useCallback(
    async (overrides = {}) => {
      try {
        setError("");
        setLoading(true);
        const data = await smartBedSearch({
          category: overrides.category ?? category,
          location: overrides.location ?? location,
          maxDistanceKm: overrides.maxDistanceKm ?? maxDistanceKm,
          minBeds: overrides.minBeds ?? minBeds,
          onlyVerified: overrides.onlyVerified ?? onlyVerified,
          searchAlternatives:
            overrides.searchAlternatives ?? forceAlternatives,
        });
        setResult(data);
      } catch (err) {
        setError(err.message || "Unable to search bed availability.");
      } finally {
        setLoading(false);
      }
    },
    [category, location, maxDistanceKm, minBeds, onlyVerified, forceAlternatives]
  );

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      try {
        const requests = [
          smartBedSearch({
            category: "General Ward",
            minBeds: 1,
            onlyVerified: false,
            searchAlternatives: false,
          }),
        ];
        if (canInitiateReferral) {
          requests.push(getReferralPatients());
        }
        const [searchData, patientData] = await Promise.all(requests);
        if (!cancelled) {
          setResult(searchData);
          if (Array.isArray(patientData)) {
            setPatients(patientData);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Unable to check bed availability.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    init();
    return () => {
      cancelled = true;
    };
  }, [canInitiateReferral]);

  const openReferralModal = (hospital) => {
    setReferralTarget(hospital);
    setReferralForm({
      patientId: patients[0]?._id || "",
      requiredBedCategory: hospital.category || category,
      clinicalPriority: "Urgent",
      referralReason: "",
    });
    setError("");
    setSuccess("");
  };

  const handleSubmitReferral = async (event) => {
    event.preventDefault();
    if (!referralTarget) return;

    setSubmittingReferral(true);
    setError("");
    setSuccess("");
    try {
      const response = await createReferral({
        patientId: referralForm.patientId,
        destinationHospitalId: referralTarget.hospitalId,
        sourceHospitalId: result?.internalHospital?._id,
        requiredBedCategory: referralForm.requiredBedCategory,
        clinicalPriority: referralForm.clinicalPriority,
        referralReason: referralForm.referralReason,
      });
      setSuccess(
        response.message ||
          "Referral request initiated. Pending destination hospital confirmation."
      );
      setReferralTarget(null);
      if (onReferralCreated) {
        onReferralCreated();
      }
    } catch (err) {
      setError(err.message || "Unable to initiate referral.");
    } finally {
      setSubmittingReferral(false);
    }
  };

  return (
    <div>
      <section className="cs-panel">
        <div className="cs-panel__header">
          <div>
            <h2>Smart Bed Availability Search</h2>
            <p>
              Step 1 checks CareSync Main Hospital&apos;s live beds first. If
              unavailable, CareSync searches registered partner hospitals sorted
              by distance.
            </p>
          </div>
        </div>

        <form
          className="cs-form"
          onSubmit={(e) => {
            e.preventDefault();
            runSearch();
          }}
        >
          <div className="cs-form-grid cs-form-grid--4">
            <div className="cs-field">
              <label htmlFor="sbs-category">Required Bed Category</label>
              <select
                id="sbs-category"
                className="cs-select"
                value={category}
                onChange={(e) => {
                  const next = e.target.value;
                  setCategory(next);
                  runSearch({ category: next });
                }}
              >
                {BED_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
                <option value="All">All Categories</option>
              </select>
            </div>

            <div className="cs-field">
              <label htmlFor="sbs-location">Location / City Filter</label>
              <input
                id="sbs-location"
                className="cs-input"
                placeholder="e.g. Belagavi, Central"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </div>

            <div className="cs-field">
              <label htmlFor="sbs-dist">Max Distance (km)</label>
              <input
                id="sbs-dist"
                className="cs-input"
                type="number"
                min="0"
                step="0.5"
                placeholder="Any distance"
                value={maxDistanceKm}
                onChange={(e) => setMaxDistanceKm(e.target.value)}
              />
            </div>

            <div className="cs-field">
              <label htmlFor="sbs-min">Minimum Available Beds</label>
              <input
                id="sbs-min"
                className="cs-input"
                type="number"
                min="1"
                step="1"
                value={minBeds}
                onChange={(e) => setMinBeds(e.target.value)}
              />
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            <div className="cs-form-actions">
              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 7,
                  fontSize: 13,
                  color: "var(--cs-text-secondary)",
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={onlyVerified}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setOnlyVerified(checked);
                    runSearch({ onlyVerified: checked });
                  }}
                  style={{ accentColor: "var(--cs-primary)" }}
                />
                Verified availability only
              </label>

              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 7,
                  fontSize: 13,
                  color: "var(--cs-text-secondary)",
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={forceAlternatives}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setForceAlternatives(checked);
                    runSearch({ searchAlternatives: checked });
                  }}
                  style={{ accentColor: "var(--cs-primary)" }}
                />
                Always show alternative partner hospitals
              </label>
            </div>

            <button type="submit" className="cs-btn cs-btn--primary">
              <SearchIcon size={15} />
              <span>Check Availability</span>
            </button>
          </div>
        </form>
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

      {loading || !result ? (
        <div className="cs-panel">Checking CareSync hospital bed inventory...</div>
      ) : (
        <>
          <section className="cs-panel">
            <div className="cs-panel__header">
              <div>
                <p className="cs-eyebrow">STEP 1 · INTERNAL HOSPITAL CHECK</p>
                <h2>{result.internalHospital?.name || "CareSync Main Hospital"}</h2>
                <p>{result.workflowGuidance}</p>
              </div>
              <span
                className={`cs-badge ${
                  result.internalAvailable
                    ? "cs-badge--success"
                    : "cs-badge--danger"
                }`}
              >
                {result.internalAvailable
                  ? `${result.internalAvailableCount} ${result.requestedCategory} Bed(s) Available`
                  : `0 ${result.requestedCategory} Beds Available`}
              </span>
            </div>

            <div className="cs-stats-grid">
              {(result.internalSummary || [])
                .filter((item) => item.totalBeds > 0 || item.category !== "Other")
                .map((item) => (
                  <StatCard
                    key={item.category}
                    title={item.category}
                    value={`${item.availableBeds} / ${item.totalBeds}`}
                    caption={`${item.occupiedBeds} occupied · Live CareSync`}
                    icon={
                      item.availableBeds > 0 ? (
                        <CheckCircleIcon size={18} />
                      ) : (
                        <BedIcon size={18} />
                      )
                    }
                    tone={item.availableBeds > 0 ? "green" : "amber"}
                  />
                ))}
            </div>

            {result.internalAvailable && !forceAlternatives && (
              <AlertBox
                tone="success"
                title="Internal Admission Available"
                message="CareSync Main Hospital has matching beds available. Continue with the standard internal admission workflow, or check 'Always show alternative partner hospitals' to browse external options."
                actionLabel="Browse Alternatives Anyway"
                onAction={() => {
                  setForceAlternatives(true);
                  runSearch({ searchAlternatives: true });
                }}
              />
            )}
          </section>

          {(!result.internalAvailable || forceAlternatives) && (
            <section className="cs-panel">
              <div className="cs-panel__header">
                <div>
                  <p className="cs-eyebrow">
                    STEP 2 · ALTERNATIVE EXTERNAL HOSPITALS
                  </p>
                  <h2>Matching Partner Hospitals</h2>
                  <p>
                    Sorted by distance when available. Hospitals with zero
                    available beds are excluded.
                  </p>
                </div>
                <span className="cs-badge cs-badge--primary">
                  {result.alternativeCount} match
                  {result.alternativeCount === 1 ? "" : "es"}
                </span>
              </div>

              <AlertBox
                tone="warning"
                title="Reported Availability Notice"
                message="External hospital counts are reported via manual or partner updates (not guaranteed real-time). Availability must be re-checked and confirmed by the destination hospital before patient admission."
              />

              {result.alternatives.length === 0 ? (
                <div className="cs-empty-state">
                  <div className="cs-empty-state__icon">
                    <BuildingIcon size={22} />
                  </div>
                  <h3>No matching external hospitals found</h3>
                  <p>
                    No active partner hospital currently reports available beds
                    matching your filters.
                  </p>
                </div>
              ) : (
                <div className="cs-grid-2" style={{ marginBottom: 0 }}>
                  {result.alternatives.map((alt) => (
                    <article
                      key={alt.availabilityId}
                      className="cs-panel"
                      style={{ marginBottom: 0 }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "flex-start",
                          gap: 10,
                          marginBottom: 12,
                        }}
                      >
                        <div>
                          <h3 style={{ fontSize: 16 }}>{alt.hospitalName}</h3>
                          <p
                            style={{
                              fontSize: 12,
                              color: "var(--cs-text-muted)",
                              marginTop: 2,
                            }}
                          >
                            {alt.hospitalCode} · {alt.dataSource}
                          </p>
                        </div>

                        <span
                          className={`cs-badge ${
                            alt.effectiveVerificationStatus === "Verified"
                              ? "cs-badge--success"
                              : "cs-badge--warning"
                          }`}
                        >
                          {alt.isStale
                            ? "Stale Report"
                            : alt.effectiveVerificationStatus}
                        </span>
                      </div>

                      <div className="cs-metric-tiles" style={{ gridTemplateColumns: "1fr 1fr" }}>
                        <div className="cs-metric-tile">
                          <span>{alt.category} (Reported)</span>
                          <strong style={{ color: "var(--cs-primary)" }}>
                            {alt.reportedAvailableBeds} / {alt.totalBeds} free
                          </strong>
                          <small style={{ color: "var(--cs-text-muted)", fontSize: 11 }}>
                            {alt.occupiedBeds} occupied
                          </small>
                        </div>
                        <div className="cs-metric-tile">
                          <span>Distance</span>
                          <strong>
                            {alt.distanceKm !== null
                              ? `${alt.distanceKm} km`
                              : "Not set"}
                          </strong>
                        </div>
                      </div>

                      {(alt.isStale || alt.effectiveVerificationStatus !== "Verified") && (
                        <p
                          style={{
                            fontSize: 12,
                            color: "var(--cs-warning-text, #92400e)",
                            background: "var(--cs-warning-bg, #fef3c7)",
                            padding: "6px 10px",
                            borderRadius: 6,
                            marginBottom: 10,
                          }}
                        >
                          {alt.isStale
                            ? "Warning: Availability report is stale (>6h old). Call hospital before transfer."
                            : "Note: Pending verification — confirm directly with hospital."}
                        </p>
                      )}

                      <div className="cs-stack" style={{ gap: 6, marginBottom: 14 }}>
                        <p
                          style={{
                            fontSize: 13,
                            color: "var(--cs-text-secondary)",
                            display: "flex",
                            alignItems: "center",
                            gap: 7,
                          }}
                        >
                          <MapPinIcon size={14} />
                          <span>
                            {alt.address}, {alt.location}
                          </span>
                        </p>
                        <p
                          style={{
                            fontSize: 13,
                            color: "var(--cs-text-secondary)",
                            display: "flex",
                            alignItems: "center",
                            gap: 7,
                          }}
                        >
                          <PhoneIcon size={14} />
                          <span>{alt.contactNumber}</span>
                        </p>
                        <p
                          style={{
                            fontSize: 12,
                            color: "var(--cs-text-muted)",
                            display: "flex",
                            alignItems: "center",
                            gap: 7,
                          }}
                        >
                          <ClockIcon size={14} />
                          <span>
                            Last updated:{" "}
                            {new Date(alt.lastUpdatedAt).toLocaleString("en-IN")}
                          </span>
                        </p>
                      </div>

                      {canInitiateReferral ? (
                        <button
                          type="button"
                          className="cs-btn cs-btn--primary cs-btn--full"
                          onClick={() => openReferralModal(alt)}
                        >
                          Initiate Referral Request
                        </button>
                      ) : (
                        <p
                          style={{
                            fontSize: 12,
                            color: "var(--cs-text-muted)",
                            padding: "8px 10px",
                            background: "var(--cs-surface-subtle)",
                            borderRadius: 8,
                          }}
                        >
                          Speak with your CareSync doctor or ward staff to
                          initiate a clinical referral to this hospital.
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}

      <Modal
        open={Boolean(referralTarget)}
        onClose={() => setReferralTarget(null)}
        eyebrow="HOSPITAL REFERRAL REQUEST"
        title={
          referralTarget
            ? `Refer Patient to ${referralTarget.hospitalName}`
            : "Initiate Referral"
        }
        subtitle="Creates a Pending referral request. Bed reservation occurs only after destination confirmation."
        size="md"
      >
        <form className="cs-form" onSubmit={handleSubmitReferral}>
          <div className="cs-field">
            <label htmlFor="ref-patient">Patient *</label>
            <select
              id="ref-patient"
              className="cs-select"
              required
              value={referralForm.patientId}
              onChange={(e) =>
                setReferralForm({ ...referralForm, patientId: e.target.value })
              }
            >
              <option value="">Select patient</option>
              {patients.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.fullName}
                  {p.age ? ` (${p.age} yrs)` : ""}
                  {p.gender ? ` · ${p.gender}` : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="cs-form-grid">
            <div className="cs-field">
              <label htmlFor="ref-category">Required Bed Category *</label>
              <select
                id="ref-category"
                className="cs-select"
                value={referralForm.requiredBedCategory}
                onChange={(e) =>
                  setReferralForm({
                    ...referralForm,
                    requiredBedCategory: e.target.value,
                  })
                }
              >
                {BED_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="cs-field">
              <label htmlFor="ref-priority">Clinical Priority *</label>
              <select
                id="ref-priority"
                className="cs-select"
                value={referralForm.clinicalPriority}
                onChange={(e) =>
                  setReferralForm({
                    ...referralForm,
                    clinicalPriority: e.target.value,
                  })
                }
              >
                <option value="Routine">Routine</option>
                <option value="Urgent">Urgent</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
          </div>

          <div className="cs-field">
            <label htmlFor="ref-reason">Clinical Referral Reason *</label>
            <textarea
              id="ref-reason"
              className="cs-textarea"
              required
              rows="3"
              value={referralForm.referralReason}
              onChange={(e) =>
                setReferralForm({
                  ...referralForm,
                  referralReason: e.target.value,
                })
              }
              placeholder="Specify required level of care, stabilization notes, and reason for external referral..."
            />
          </div>

          <div className="cs-modal__actions">
            <button
              type="button"
              className="cs-btn cs-btn--secondary"
              onClick={() => setReferralTarget(null)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="cs-btn cs-btn--primary"
              disabled={submittingReferral || !referralForm.patientId}
            >
              {submittingReferral ? "Submitting..." : "Submit Referral Request"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
