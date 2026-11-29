import { useCallback, useEffect, useState } from "react";
import AlertBox from "../AlertBox";
import DataTable from "../DataTable";
import Modal from "../Modal";
import StatCard from "../StatCard";
import {
  ActivityIcon,
  CheckCircleIcon,
  ClipboardIcon,
  ClockIcon,
  RefreshIcon,
} from "../Icons";
import {
  REFERRAL_STATUSES,
  getReferrals,
  updateReferralStatus,
} from "../../services/hospitalReferralApi";

const statusBadgeTone = {
  Pending: "cs-badge--warning",
  Accepted: "cs-badge--success",
  Rejected: "cs-badge--danger",
  "Transfer In Progress": "cs-badge--info",
  Completed: "cs-badge--primary",
  Cancelled: "cs-badge--neutral",
};

const priorityBadgeTone = {
  Critical: "cs-badge--danger",
  Urgent: "cs-badge--warning",
  Routine: "cs-badge--info",
};

export default function ReferralListPanel({ role = "patient", refreshKey = 0 }) {
  const isCoordinator = role === "admin" || role === "staff";
  const isDoctor = role === "doctor";

  const [referrals, setReferrals] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    pending: 0,
    accepted: 0,
    rejected: 0,
    transferInProgress: 0,
    completed: 0,
  });
  const [statusFilter, setStatusFilter] = useState("All");
  const [directionFilter, setDirectionFilter] = useState("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [selectedReferral, setSelectedReferral] = useState(null);
  const [decisionModal, setDecisionModal] = useState(null);
  const [decisionNotes, setDecisionNotes] = useState("");
  const [partnerContactName, setPartnerContactName] = useState("");
  const [updatingId, setUpdatingId] = useState(null);

  const loadReferrals = useCallback(async () => {
    try {
      setError("");
      setLoading(true);
      const data = await getReferrals({
        status: statusFilter,
        direction: isCoordinator ? directionFilter : "All",
      });
      setReferrals(data.referrals || []);
      if (data.summary) setSummary(data.summary);
    } catch (err) {
      setError(err.message || "Unable to load hospital referrals.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, directionFilter, isCoordinator]);

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      try {
        const data = await getReferrals({
          status: statusFilter,
          direction: isCoordinator ? directionFilter : "All",
        });
        if (!cancelled) {
          setReferrals(data.referrals || []);
          if (data.summary) setSummary(data.summary);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Unable to load hospital referrals.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    init();
    return () => {
      cancelled = true;
    };
  }, [statusFilter, directionFilter, isCoordinator, refreshKey]);

  const handleStatusChange = async (referralId, nextStatus, extra = {}) => {
    setUpdatingId(referralId);
    setError("");
    setSuccess("");
    try {
      const response = await updateReferralStatus(referralId, {
        status: nextStatus,
        ...extra,
      });
      setSuccess(response.message || `Referral updated to ${nextStatus}.`);
      setDecisionModal(null);
      setDecisionNotes("");
      setPartnerContactName("");
      await loadReferrals();
      if (selectedReferral?._id === referralId && response.referral) {
        setSelectedReferral(response.referral);
      }
    } catch (err) {
      setError(err.message || "Unable to update referral status.");
    } finally {
      setUpdatingId(null);
    }
  };

  const columns = [
    {
      key: "referralCode",
      label: "Referral ID",
      render: (r) => (
        <div>
          <strong style={{ color: "var(--cs-primary)" }}>
            {r.referralCode}
          </strong>
          <div style={{ fontSize: 11, color: "var(--cs-text-muted)" }}>
            {new Date(r.requestedAt).toLocaleString("en-IN")}
          </div>
        </div>
      ),
    },
    ...(role !== "patient"
      ? [
          {
            key: "patient",
            label: "Patient",
            render: (r) => (
              <div>
                <strong>{r.patient?.fullName || "Patient"}</strong>
                {r.patient?.age !== undefined && (
                  <div style={{ fontSize: 11, color: "var(--cs-text-muted)" }}>
                    {r.patient.age} yrs · {r.patient.gender || "—"}
                  </div>
                )}
              </div>
            ),
          },
        ]
      : []),
    {
      key: "hospitals",
      label: "Source → Destination",
      render: (r) => (
        <div>
          <strong>{r.destinationHospital?.name || "Partner Hospital"}</strong>
          <div style={{ fontSize: 11, color: "var(--cs-text-muted)" }}>
            From: {r.sourceHospital?.name || "CareSync"} ·{" "}
            {r.destinationHospital?.location || ""}
          </div>
        </div>
      ),
    },
    {
      key: "requiredBedCategory",
      label: "Bed Category",
      render: (r) => (
        <div>
          <span>{r.requiredBedCategory}</span>
          <div style={{ marginTop: 4 }}>
            <span
              className={`cs-badge ${
                priorityBadgeTone[r.clinicalPriority] || "cs-badge--neutral"
              }`}
            >
              {r.clinicalPriority}
            </span>
          </div>
        </div>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (r) => (
        <div>
          <span
            className={`cs-badge ${
              statusBadgeTone[r.status] || "cs-badge--neutral"
            }`}
          >
            {r.status}
          </span>
          {r.bedReserved && (
            <div
              style={{
                fontSize: 11,
                color: "var(--cs-success)",
                fontWeight: 700,
                marginTop: 4,
              }}
            >
              1 Bed Confirmed/Reserved
            </div>
          )}
        </div>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      render: (r) => (
        <div className="cs-form-actions">
          <button
            type="button"
            className="cs-btn cs-btn--secondary cs-btn--sm"
            onClick={() => setSelectedReferral(r)}
          >
            Details
          </button>

          {isCoordinator && r.status === "Pending" && (
            <>
              <button
                type="button"
                className="cs-btn cs-btn--success cs-btn--sm"
                disabled={updatingId === r._id}
                onClick={() =>
                  setDecisionModal({ referral: r, targetStatus: "Accepted" })
                }
              >
                Accept
              </button>
              <button
                type="button"
                className="cs-btn cs-btn--danger cs-btn--sm"
                disabled={updatingId === r._id}
                onClick={() =>
                  setDecisionModal({ referral: r, targetStatus: "Rejected" })
                }
              >
                Reject
              </button>
            </>
          )}

          {isCoordinator && r.status === "Accepted" && (
            <button
              type="button"
              className="cs-btn cs-btn--primary cs-btn--sm"
              disabled={updatingId === r._id}
              onClick={() =>
                handleStatusChange(r._id, "Transfer In Progress")
              }
            >
              Start Transfer
            </button>
          )}

          {isCoordinator &&
            ["Accepted", "Transfer In Progress"].includes(r.status) && (
              <button
                type="button"
                className="cs-btn cs-btn--soft cs-btn--sm"
                disabled={updatingId === r._id}
                onClick={() => handleStatusChange(r._id, "Completed")}
              >
                Complete
              </button>
            )}

          {(isCoordinator || isDoctor) &&
            ["Pending", "Accepted"].includes(r.status) && (
              <button
                type="button"
                className="cs-btn cs-btn--danger cs-btn--sm"
                disabled={updatingId === r._id}
                onClick={() => handleStatusChange(r._id, "Cancelled")}
              >
                Cancel
              </button>
            )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <section className="cs-stats-grid">
        <StatCard
          title="Total Referrals"
          value={summary.total}
          icon={<ClipboardIcon size={19} />}
          tone="teal"
        />
        <StatCard
          title="Pending"
          value={summary.pending}
          icon={<ClockIcon size={19} />}
          tone="amber"
        />
        <StatCard
          title="Accepted"
          value={summary.accepted}
          icon={<CheckCircleIcon size={19} />}
          tone="green"
        />
        <StatCard
          title="Completed"
          value={summary.completed}
          icon={<ActivityIcon size={19} />}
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
            <h2>
              {role === "patient"
                ? "My Hospital Referrals"
                : "Referral Requests & Coordination"}
            </h2>
            <p>
              {role === "patient"
                ? "Track your referral status and destination hospital contact details."
                : "Accepting a referral re-checks destination availability inside a database transaction before reserving 1 bed."}
            </p>
          </div>

          <div className="cs-form-actions">
            {isCoordinator && (
              <select
                className="cs-select cs-select--compact"
                value={directionFilter}
                onChange={(e) => setDirectionFilter(e.target.value)}
                aria-label="Filter referral direction"
              >
                <option value="All">All Directions</option>
                <option value="outgoing">Outgoing Referrals</option>
                <option value="incoming">Incoming Referrals</option>
              </select>
            )}

            <select
              className="cs-select cs-select--compact"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter referral status"
            >
              <option value="All">All Statuses</option>
              {REFERRAL_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="cs-btn cs-btn--secondary cs-btn--sm"
              onClick={loadReferrals}
            >
              <RefreshIcon size={14} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <DataTable
          columns={columns}
          rows={referrals}
          loading={loading}
          loadingText="Loading referrals..."
          emptyTitle="No referral requests found"
          emptyMessage={
            role === "patient"
              ? "You currently have no hospital referral requests."
              : "Use Smart Bed Search to initiate a referral when an internal bed is unavailable."
          }
        />
      </section>

      <Modal
        open={Boolean(selectedReferral)}
        onClose={() => setSelectedReferral(null)}
        eyebrow="REFERRAL DETAILS & HISTORY"
        title={selectedReferral?.referralCode}
        subtitle={
          selectedReferral?.destinationHospital?.name || "Referral Record"
        }
        size="md"
      >
        {selectedReferral && (
          <>
            <div className="cs-detail-list" style={{ marginBottom: 18 }}>
              {selectedReferral.patient && (
                <div className="cs-detail-row">
                  <span>Patient</span>
                  <strong>{selectedReferral.patient.fullName}</strong>
                </div>
              )}
              <div className="cs-detail-row">
                <span>Destination Hospital</span>
                <strong>{selectedReferral.destinationHospital?.name}</strong>
              </div>
              <div className="cs-detail-row">
                <span>Destination Address</span>
                <strong>
                  {selectedReferral.destinationHospital?.address},{" "}
                  {selectedReferral.destinationHospital?.location}
                </strong>
              </div>
              <div className="cs-detail-row">
                <span>Destination Contact</span>
                <strong>
                  {selectedReferral.destinationHospital?.contactNumber}
                </strong>
              </div>
              <div className="cs-detail-row">
                <span>Bed Category</span>
                <strong>{selectedReferral.requiredBedCategory}</strong>
              </div>
              <div className="cs-detail-row">
                <span>Referral Status</span>
                <span
                  className={`cs-badge ${
                    statusBadgeTone[selectedReferral.status] ||
                    "cs-badge--neutral"
                  }`}
                >
                  {selectedReferral.status}
                </span>
              </div>
              <div className="cs-detail-row">
                <span>Bed Reservation</span>
                <strong>
                  {selectedReferral.bedReserved
                    ? "Confirmed & 1 bed reserved"
                    : "Not reserved yet (awaiting acceptance)"}
                </strong>
              </div>
              <div className="cs-detail-row">
                <span>Clinical Reason</span>
                <strong>{selectedReferral.referralReason}</strong>
              </div>
              {selectedReferral.availabilityNote && (
                <div className="cs-detail-row">
                  <span>Availability Check</span>
                  <strong>{selectedReferral.availabilityNote}</strong>
                </div>
              )}
              {selectedReferral.partnerContactName && (
                <div className="cs-detail-row">
                  <span>Partner Contact</span>
                  <strong>{selectedReferral.partnerContactName}</strong>
                </div>
              )}
              {selectedReferral.decisionNotes && (
                <div className="cs-detail-row">
                  <span>Decision Notes</span>
                  <strong>{selectedReferral.decisionNotes}</strong>
                </div>
              )}
            </div>

            {selectedReferral.history?.length > 0 && (
              <div>
                <h3 style={{ fontSize: 14, marginBottom: 10 }}>
                  Audit Timeline
                </h3>
                <div className="cs-stack" style={{ gap: 8 }}>
                  {selectedReferral.history.map((entry, idx) => (
                    <div
                      key={`${entry.timestamp}-${idx}`}
                      className="cs-metric-tile"
                      style={{ padding: "10px 12px" }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          gap: 8,
                        }}
                      >
                        <strong style={{ fontSize: 13 }}>{entry.status}</strong>
                        <span>
                          {new Date(entry.timestamp).toLocaleString("en-IN")}
                        </span>
                      </div>
                      <p
                        style={{
                          fontSize: 12,
                          color: "var(--cs-text-secondary)",
                          marginTop: 4,
                        }}
                      >
                        {entry.note} — {entry.changedBy} ({entry.changedByRole})
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="cs-modal__actions">
              <button
                type="button"
                className="cs-btn cs-btn--primary"
                onClick={() => setSelectedReferral(null)}
              >
                Close
              </button>
            </div>
          </>
        )}
      </Modal>

      <Modal
        open={Boolean(decisionModal)}
        onClose={() => setDecisionModal(null)}
        eyebrow="PARTNER CONFIRMATION"
        title={
          decisionModal
            ? `${decisionModal.targetStatus} Referral · ${decisionModal.referral.referralCode}`
            : "Update Referral"
        }
        size="sm"
      >
        {decisionModal && (
          <form
            className="cs-form"
            onSubmit={(e) => {
              e.preventDefault();
              handleStatusChange(
                decisionModal.referral._id,
                decisionModal.targetStatus,
                { decisionNotes, partnerContactName }
              );
            }}
          >
            {decisionModal.targetStatus === "Accepted" && (
              <AlertBox
                tone="info"
                message="Confirming acceptance will atomically re-check destination hospital availability and reserve 1 bed in a database transaction."
              />
            )}

            <div className="cs-field">
              <label htmlFor="partner-contact">
                Destination Hospital Contact Person
              </label>
              <input
                id="partner-contact"
                className="cs-input"
                value={partnerContactName}
                onChange={(e) => setPartnerContactName(e.target.value)}
                placeholder="e.g. Dr. Mehta / Admissions Desk"
              />
            </div>

            <div className="cs-field">
              <label htmlFor="decision-notes">Decision Notes</label>
              <textarea
                id="decision-notes"
                className="cs-textarea"
                rows="3"
                value={decisionNotes}
                onChange={(e) => setDecisionNotes(e.target.value)}
                placeholder="Notes on bed confirmation, ambulance readiness, or rejection reason..."
              />
            </div>

            <div className="cs-modal__actions">
              <button
                type="button"
                className="cs-btn cs-btn--secondary"
                onClick={() => setDecisionModal(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className={`cs-btn ${
                  decisionModal.targetStatus === "Accepted"
                    ? "cs-btn--primary"
                    : "cs-btn--danger-solid"
                }`}
                disabled={updatingId === decisionModal.referral._id}
              >
                {updatingId === decisionModal.referral._id
                  ? "Processing..."
                  : `Confirm ${decisionModal.targetStatus}`}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
