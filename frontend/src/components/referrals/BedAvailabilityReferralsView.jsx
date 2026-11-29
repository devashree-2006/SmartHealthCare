import { useState } from "react";
import PageHeader from "../PageHeader";
import SmartBedSearchPanel from "./SmartBedSearchPanel";
import ReferralListPanel from "./ReferralListPanel";
import ExternalHospitalsPanel from "./ExternalHospitalsPanel";

export default function BedAvailabilityReferralsView({
  role = "patient",
  initialTab = "search",
}) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [referralRefreshKey, setReferralRefreshKey] = useState(0);

  const tabsByRole = {
    admin: [
      { id: "search", label: "Smart Bed Search" },
      { id: "referrals", label: "Hospital Referrals" },
      { id: "hospitals", label: "External Hospitals & Beds" },
    ],
    staff: [
      { id: "search", label: "Smart Bed Search" },
      { id: "referrals", label: "Referral Coordination" },
      { id: "hospitals", label: "Update External Availability" },
    ],
    doctor: [
      { id: "search", label: "Bed Check & Initiate Referral" },
      { id: "referrals", label: "Referral Progress" },
    ],
    patient: [
      { id: "search", label: "Bed Availability & Alternatives" },
      { id: "referrals", label: "My Referrals" },
    ],
  };

  const tabs = tabsByRole[role] || tabsByRole.patient;

  const subtitles = {
    admin:
      "Check CareSync beds, manage partner hospitals, update external availability, and oversee all referrals.",
    staff:
      "Update external hospital bed counts, coordinate incoming/outgoing transfers, and manage referral statuses.",
    doctor:
      "Check CareSync bed availability, search partner hospitals when full, and initiate clinical referrals.",
    patient:
      "View CareSync bed availability, explore alternative partner hospitals if needed, and track your referral status.",
  };

  return (
    <div>
      <PageHeader
        eyebrow={`${role.toUpperCase()} WORKSPACE · NETWORK`}
        title="Bed Availability & Referrals"
        subtitle={subtitles[role]}
      />

      <div className="cs-filter-pills" style={{ marginBottom: 20 }}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`cs-filter-pill ${
              activeTab === tab.id ? "is-active" : ""
            }`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "search" && (
        <SmartBedSearchPanel
          role={role}
          onReferralCreated={() => {
            setReferralRefreshKey((k) => k + 1);
            setActiveTab("referrals");
          }}
        />
      )}

      {activeTab === "referrals" && (
        <ReferralListPanel role={role} refreshKey={referralRefreshKey} />
      )}

      {activeTab === "hospitals" && (role === "admin" || role === "staff") && (
        <ExternalHospitalsPanel role={role} />
      )}
    </div>
  );
}
