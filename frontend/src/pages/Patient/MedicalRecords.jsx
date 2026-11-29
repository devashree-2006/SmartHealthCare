import { useCallback, useEffect, useMemo, useState } from "react";
import PageHeader from "../../components/PageHeader";
import AlertBox from "../../components/AlertBox";
import Modal from "../../components/Modal";
import {
  DownloadIcon,
  FileTextIcon,
  HeartPulseIcon,
  RefreshIcon,
  SearchIcon,
} from "../../components/Icons";
import {
  getMyMedicalRecords,
  getMyPrescriptions,
} from "../../services/careSyncApi";

const RECORD_FILTERS = [
  "All",
  "Consultation",
  "Lab Report",
  "Imaging",
  "Discharge Summary",
  "Prescriptions",
];

export default function MedicalRecords() {
  const [records, setRecords] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [activeFilter, setActiveFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [selectedItem, setSelectedItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadClinicalData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [recs, rxs] = await Promise.all([
        getMyMedicalRecords(),
        getMyPrescriptions(),
      ]);
      setRecords(Array.isArray(recs) ? recs : []);
      setPrescriptions(Array.isArray(rxs) ? rxs : []);
    } catch (err) {
      setError(err.message || "Unable to fetch medical records.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getMyMedicalRecords(), getMyPrescriptions()])
      .then(([recs, rxs]) => {
        if (cancelled) return;
        setRecords(Array.isArray(recs) ? recs : []);
        setPrescriptions(Array.isArray(rxs) ? rxs : []);
        setError("");
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || "Unable to fetch medical records.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const normalizedItems = useMemo(() => {
    const recItems = records.map((rec) => ({
      id: rec._id,
      kind: "record",
      code: rec.recordCode,
      category: rec.recordType,
      title: rec.title,
      summary: rec.summary,
      diagnosis: rec.diagnosis || "",
      details: rec.details || "",
      doctorName: rec.doctorId?.name || "CareSync Physician",
      department: rec.departmentName || rec.departmentId?.name || "Clinical Care",
      date: rec.recordedAt || rec.createdAt,
      vitals: rec.vitals || null,
      raw: rec,
    }));

    const rxItems = prescriptions.map((rx) => ({
      id: rx._id,
      kind: "prescription",
      code: rx.prescriptionCode,
      category: "Prescriptions",
      title: `Prescription: ${rx.diagnosis}`,
      summary: `${rx.medications?.length || 0} prescribed medication(s) · Status: ${rx.status}`,
      diagnosis: rx.diagnosis,
      details: rx.notes || "",
      doctorName: rx.doctorId?.name || "Prescribing Doctor",
      department: rx.doctorId?.specialization || "Pharmacy / Outpatient",
      date: rx.prescribedAt || rx.createdAt,
      medications: rx.medications || [],
      status: rx.status,
      raw: rx,
    }));

    return [...recItems, ...rxItems].sort(
      (a, b) => new Date(b.date) - new Date(a.date)
    );
  }, [records, prescriptions]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return normalizedItems.filter((item) => {
      const matchesFilter =
        activeFilter === "All" || item.category === activeFilter;
      const medsText = (item.medications || [])
        .map((m) => `${m.name} ${m.dosage}`)
        .join(" ");
      const matchesQuery =
        !q ||
        `${item.code} ${item.title} ${item.summary} ${item.diagnosis} ${item.doctorName} ${item.department} ${medsText}`
          .toLowerCase()
          .includes(q);
      return matchesFilter && matchesQuery;
    });
  }, [normalizedItems, activeFilter, search]);

  const downloadSummary = (item) => {
    const lines = [
      "CARESYNC SMART HEALTHCARE PLATFORM",
      `Document Code: ${item.code}`,
      `Category: ${item.category}`,
      `Title: ${item.title}`,
      `Doctor: ${item.doctorName}`,
      `Department: ${item.department}`,
      `Date: ${new Date(item.date).toLocaleString()}`,
      item.diagnosis ? `Diagnosis: ${item.diagnosis}` : null,
      `Summary: ${item.summary}`,
      item.details ? `Details / Notes: ${item.details}` : null,
      item.vitals && Object.values(item.vitals).some(Boolean)
        ? `Vitals: BP ${item.vitals.bloodPressure || "-"}, HR ${
            item.vitals.heartRate || "-"
          }, Temp ${item.vitals.temperature || "-"}, SpO2 ${
            item.vitals.oxygenSaturation || "-"
          }`
        : null,
      ...(item.medications?.length
        ? [
            "Medications:",
            ...item.medications.map(
              (m, idx) =>
                `  ${idx + 1}. ${m.name} — ${m.dosage}, ${m.frequency} (${m.duration})${
                  m.instructions ? ` [${m.instructions}]` : ""
                }`
            ),
          ]
        : []),
    ]
      .filter(Boolean)
      .join("\n");

    const blob = new Blob([lines], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${item.code || "caresync-record"}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="cs-stack">
      <PageHeader
        eyebrow="PATIENT PORTAL · CLINICAL ARCHIVE"
        title="Medical Records & Prescriptions"
        subtitle="Access clinician notes, diagnostic summaries, and active medication orders from CareSync."
        actions={
          <button
            type="button"
            className="cs-btn cs-btn--secondary"
            onClick={loadClinicalData}
            disabled={loading}
          >
            <RefreshIcon size={16} />
            <span>{loading ? "Refreshing..." : "Refresh Records"}</span>
          </button>
        }
      />

      {error && (
        <AlertBox
          tone="danger"
          message={error}
          actionLabel="Retry"
          onAction={loadClinicalData}
        />
      )}

      <section className="cs-panel">
        <div className="cs-toolbar">
          <div className="cs-search-wrap">
            <SearchIcon size={16} />
            <input
              type="search"
              className="cs-input"
              placeholder="Search diagnosis, doctor, medication, or record code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="cs-filter-pills">
            {RECORD_FILTERS.map((filter) => (
              <button
                key={filter}
                type="button"
                className={`cs-filter-pill ${
                  activeFilter === filter ? "is-active" : ""
                }`}
                onClick={() => setActiveFilter(filter)}
              >
                {filter}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <p className="cs-muted" style={{ marginTop: 16 }}>
            Loading your medical records and prescriptions...
          </p>
        ) : filteredItems.length === 0 ? (
          <div className="cs-empty-state" style={{ marginTop: 16 }}>
            <strong>No matching records found</strong>
            <p>
              {normalizedItems.length === 0
                ? "Your CareSync clinicians have not published records yet."
                : "Try clearing your search or selecting another category filter."}
            </p>
          </div>
        ) : (
          <div className="cs-grid-2" style={{ marginTop: 16 }}>
            {filteredItems.map((item) => (
              <article key={`${item.kind}-${item.id}`} className="cs-list-card">
                <div className="cs-list-card__top">
                  <div>
                    <span className="cs-eyebrow">{item.code}</span>
                    <h3>{item.title}</h3>
                  </div>
                  <span
                    className={`cs-badge ${
                      item.kind === "prescription"
                        ? item.status === "Active"
                          ? "cs-badge--success"
                          : "cs-badge--neutral"
                        : "cs-badge--info"
                    }`}
                  >
                    {item.kind === "prescription" ? item.status : item.category}
                  </span>
                </div>

                <p className="cs-muted">
                  {item.doctorName} · {item.department} ·{" "}
                  {new Date(item.date).toLocaleDateString()}
                </p>
                <p>{item.summary}</p>

                <div className="cs-form-actions" style={{ marginTop: 12 }}>
                  <button
                    type="button"
                    className="cs-btn cs-btn--secondary cs-btn--sm"
                    onClick={() => setSelectedItem(item)}
                  >
                    {item.kind === "prescription" ? (
                      <HeartPulseIcon size={15} />
                    ) : (
                      <FileTextIcon size={15} />
                    )}
                    <span>View Details</span>
                  </button>
                  <button
                    type="button"
                    className="cs-btn cs-btn--ghost cs-btn--sm"
                    onClick={() => downloadSummary(item)}
                  >
                    <DownloadIcon size={15} />
                    <span>Download</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <Modal
        open={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        eyebrow={selectedItem?.code}
        title={selectedItem?.title}
        subtitle={
          selectedItem
            ? `${selectedItem.doctorName} · ${selectedItem.department}`
            : ""
        }
      >
        {selectedItem && (
          <div className="cs-stack">
            <div className="cs-detail-list">
              <div>
                <span>Category</span>
                <strong>{selectedItem.category}</strong>
              </div>
              <div>
                <span>Date</span>
                <strong>{new Date(selectedItem.date).toLocaleString()}</strong>
              </div>
              {selectedItem.diagnosis && (
                <div>
                  <span>Diagnosis</span>
                  <strong>{selectedItem.diagnosis}</strong>
                </div>
              )}
            </div>

            <div>
              <strong>Clinical Summary</strong>
              <p>{selectedItem.summary}</p>
            </div>

            {selectedItem.details && (
              <div>
                <strong>Notes & Details</strong>
                <p>{selectedItem.details}</p>
              </div>
            )}

            {selectedItem.vitals &&
              Object.values(selectedItem.vitals).some(Boolean) && (
                <div>
                  <strong>Recorded Vitals</strong>
                  <div className="cs-detail-list" style={{ marginTop: 8 }}>
                    {selectedItem.vitals.bloodPressure && (
                      <div>
                        <span>Blood Pressure</span>
                        <strong>{selectedItem.vitals.bloodPressure}</strong>
                      </div>
                    )}
                    {selectedItem.vitals.heartRate && (
                      <div>
                        <span>Heart Rate</span>
                        <strong>{selectedItem.vitals.heartRate}</strong>
                      </div>
                    )}
                    {selectedItem.vitals.temperature && (
                      <div>
                        <span>Temperature</span>
                        <strong>{selectedItem.vitals.temperature}</strong>
                      </div>
                    )}
                    {selectedItem.vitals.oxygenSaturation && (
                      <div>
                        <span>SpO2</span>
                        <strong>{selectedItem.vitals.oxygenSaturation}</strong>
                      </div>
                    )}
                  </div>
                </div>
              )}

            {selectedItem.medications?.length > 0 && (
              <div>
                <strong>Prescribed Medications</strong>
                <div className="cs-stack" style={{ marginTop: 8 }}>
                  {selectedItem.medications.map((med, idx) => (
                    <div key={`${med.name}-${idx}`} className="cs-list-card">
                      <strong>{med.name}</strong>
                      <p className="cs-muted">
                        {med.dosage} · {med.frequency} · {med.duration}
                      </p>
                      {med.instructions && <p>{med.instructions}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="cs-form-actions">
              <button
                type="button"
                className="cs-btn cs-btn--primary"
                onClick={() => downloadSummary(selectedItem)}
              >
                <DownloadIcon size={16} />
                <span>Download Summary</span>
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
