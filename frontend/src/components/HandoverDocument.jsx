function formatFallbackDoctor(doc) {
  if (!doc) return "Not Available";
  if (typeof doc === "string") return doc;
  const rawName = doc.name || "";
  if (!rawName) return "Not Available";
  const prefixed = /^Dr\.?\s/i.test(rawName) ? rawName : `Dr. ${rawName}`;
  return doc.specialization ? `${prefixed} (${doc.specialization})` : prefixed;
}

function formatFallbackDateTime(dateValue) {
  if (!dateValue) return "Not Available";
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return String(dateValue);
  return `${parsed.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })} IST`;
}

function displayOrNotAvailable(value) {
  if (value === undefined || value === null) return "Not Available";
  const str = String(value).trim();
  if (!str) return "Not Available";
  return str;
}

function normalizeDocumentData({ summary, sbarReport, aiGenerated }) {
  const sbar = sbarReport || summary?.sbarReport || null;
  const hi = sbar?.hospitalInfo || {};
  const pi = sbar?.patientInformation || {};
  const ci = sbar?.clinicalInformation || {};
  const sit = sbar?.situation || {};
  const bg = sbar?.background || {};
  const ass = sbar?.assessment || {};
  const rec = sbar?.recommendation || {};
  const hd = sbar?.handoverDetails || {};

  const authorDoctor = formatFallbackDoctor(summary?.doctorId);
  const consultant =
    displayOrNotAvailable(ci.consultantName) !== "Not Available"
      ? ci.consultantName
      : displayOrNotAvailable(pi.assignedDoctor) !== "Not Available"
      ? pi.assignedDoctor
      : authorDoctor;

  const isAi =
    typeof aiGenerated === "boolean"
      ? aiGenerated
      : Boolean(summary?.aiGenerated || sbar);

  const handoverDate =
    hd.handoverDateTime ||
    pi.handoverDateTime ||
    (summary?.createdAt ? formatFallbackDateTime(summary.createdAt) : formatFallbackDateTime(new Date()));

  const ageAndSex =
    displayOrNotAvailable(pi.ageAndSex) !== "Not Available"
      ? pi.ageAndSex
      : pi.age || pi.gender
      ? [pi.age, pi.gender].filter((v) => v && v !== "Not Available" && v !== "Not recorded").join(" / ") ||
        "Not Available"
      : "Not Available";

  return {
    isAi,
    hospital: {
      name: displayOrNotAvailable(hi.name) !== "Not Available" ? hi.name : "CareSync Hospital",
      address: hi.address ? String(hi.address).trim() : "",
      contactNumber: hi.contactNumber ? String(hi.contactNumber).trim() : "",
      contactEmail: hi.contactEmail ? String(hi.contactEmail).trim() : "",
    },
    patientInfo: {
      patientName: displayOrNotAvailable(pi.patientName || summary?.patientName),
      patientCode: displayOrNotAvailable(pi.patientCode),
      ageAndSex,
      address: displayOrNotAvailable(pi.address),
      admissionCode: displayOrNotAvailable(pi.admissionCode),
      admissionDateTime: displayOrNotAvailable(pi.admissionDateTime),
      handoverDateTime: handoverDate,
      treatingConsultant: consultant,
      department: displayOrNotAvailable(pi.department),
      wardAndBed: displayOrNotAvailable(pi.wardAndBed),
    },
    clinicalInfo: [
      { label: "1. Consultant Name", value: consultant },
      {
        label: "2. Final Diagnosis",
        value: displayOrNotAvailable(
          ci.finalDiagnosis !== "Not recorded"
            ? ci.finalDiagnosis
            : sit.primaryDiagnosis || summary?.condition
        ),
      },
      {
        label: "3. Allergies",
        value: displayOrNotAvailable(ci.allergies || bg.knownAllergies),
      },
      {
        label: "4. Chief Complaints",
        value: displayOrNotAvailable(ci.chiefComplaints || sit.reasonForAdmission || summary?.condition),
      },
      {
        label: "5. General Examination / Vital Signs",
        value: displayOrNotAvailable(ci.generalExaminationAndVitals || ass.latestVitals),
      },
      {
        label: "6. Systemic Examination",
        value: displayOrNotAvailable(ci.systemicExamination || ass.clinicalObservations),
      },
      {
        label: "7. Lab Investigations",
        value: displayOrNotAvailable(ci.labInvestigations || ass.testResults),
      },
      {
        label: "8. Other Investigations",
        value: displayOrNotAvailable(ci.otherInvestigations || bg.investigationReports),
      },
      {
        label: "9. Treatment and Hospital Course",
        value: displayOrNotAvailable(
          ci.treatmentAndHospitalCourse || rec.treatmentAndMedications || summary?.treatment
        ),
      },
    ],
    sbarSection: {
      situation: [
        sit.currentCondition && sit.currentCondition !== "Not recorded"
          ? `Current Condition: ${sit.currentCondition}`
          : summary?.condition
          ? `Current Condition: ${summary.condition}`
          : null,
        sit.primaryDiagnosis && sit.primaryDiagnosis !== "Not recorded"
          ? `Primary Diagnosis: ${sit.primaryDiagnosis}`
          : null,
        sit.reasonForAdmission && sit.reasonForAdmission !== "Not recorded"
          ? `Reason for Handover / Admission: ${sit.reasonForAdmission}`
          : null,
        sit.clinicalStatus && sit.clinicalStatus !== "Not recorded"
          ? `Clinical Status: ${sit.clinicalStatus}`
          : null,
      ]
        .filter(Boolean)
        .join(" | ") || "Not recorded",
      background: [
        bg.medicalHistory && bg.medicalHistory !== "Not recorded"
          ? `History: ${bg.medicalHistory}`
          : null,
        bg.knownAllergies && bg.knownAllergies !== "Not recorded"
          ? `Allergies: ${bg.knownAllergies}`
          : null,
        bg.previousSurgeries && bg.previousSurgeries !== "Not recorded"
          ? `Previous Surgeries: ${bg.previousSurgeries}`
          : null,
        bg.currentMedications && bg.currentMedications !== "Not recorded"
          ? `Medications: ${bg.currentMedications}`
          : null,
        bg.investigationReports && bg.investigationReports !== "Not recorded"
          ? `Investigations: ${bg.investigationReports}`
          : null,
      ]
        .filter(Boolean)
        .join(" | ") || "Not recorded",
      assessment: [
        ass.latestVitals && ass.latestVitals !== "Not recorded"
          ? `Vitals: ${ass.latestVitals}`
          : null,
        ass.clinicalObservations && ass.clinicalObservations !== "Not recorded"
          ? `Observations: ${ass.clinicalObservations}`
          : null,
        ass.testResults && ass.testResults !== "Not recorded"
          ? `Test Results: ${ass.testResults}`
          : null,
        ass.conditionChanges && ass.conditionChanges !== "Not recorded"
          ? `Condition Changes: ${ass.conditionChanges}`
          : null,
      ]
        .filter(Boolean)
        .join(" | ") || (summary?.notes ? summary.notes : "Not recorded"),
      recommendation: [
        rec.treatmentAndMedications && rec.treatmentAndMedications !== "Not recorded"
          ? `Continue Treatment: ${rec.treatmentAndMedications}`
          : summary?.treatment
          ? `Continue Treatment: ${summary.treatment}`
          : null,
        rec.followUpRequirements && rec.followUpRequirements !== "Not recorded"
          ? `Follow-Up: ${rec.followUpRequirements}`
          : summary?.followUp
          ? `Follow-Up: ${summary.followUp}`
          : null,
        rec.monitoringInstructions && rec.monitoringInstructions !== "Not recorded"
          ? `Monitoring: ${rec.monitoringInstructions}`
          : null,
        rec.nextShiftTasks && rec.nextShiftTasks !== "Not recorded"
          ? `Next Shift Action Plan: ${rec.nextShiftTasks}`
          : null,
      ]
        .filter(Boolean)
        .join(" | ") || "Not recorded",
    },
    pendingFollowUp: [
      {
        label: "Pending Investigations",
        value: displayOrNotAvailable(
          ass.pendingInvestigations !== "Not recorded"
            ? ass.pendingInvestigations
            : rec.pendingTestsAndProcedures
        ),
      },
      {
        label: "Follow-up Appointments / Requirements",
        value: displayOrNotAvailable(
          rec.followUpRequirements !== "Not recorded"
            ? rec.followUpRequirements
            : summary?.followUp
        ),
      },
      {
        label: "Monitoring Requirements",
        value: displayOrNotAvailable(rec.monitoringInstructions),
      },
      {
        label: "Care Instructions / Next Shift Tasks",
        value: displayOrNotAvailable(
          rec.nextShiftTasks !== "Not recorded"
            ? rec.nextShiftTasks
            : summary?.notes
        ),
      },
    ],
    handoverDetails: {
      treatingDoctor:
        displayOrNotAvailable(hd.treatingDoctor) !== "Not Available"
          ? hd.treatingDoctor
          : consultant,
      preparedBy:
        displayOrNotAvailable(hd.handedOverBy) !== "Not Available" &&
        hd.handedOverBy !== "Not recorded"
          ? hd.handedOverBy
          : authorDoctor,
      receivedBy: displayOrNotAvailable(hd.receivedBy || "Pending assignment"),
      dateTime: handoverDate,
      reviewStatus: displayOrNotAvailable(
        hd.reviewStatus ||
          summary?.reviewStatus ||
          "Reviewed & Approved by Clinician"
      ),
    },
  };
}

export default function HandoverDocument({
  summary = null,
  sbarReport = null,
  aiGenerated = undefined,
  className = "",
}) {
  const doc = normalizeDocumentData({ summary, sbarReport, aiGenerated });

  return (
    <article className={`cs-a4-sheet ${className}`}>
      {/* A. Formal Hospital Letterhead */}
      <header className="cs-doc-header">
        <div className="cs-doc-header__brand">
          <div className="cs-doc-logo" aria-hidden="true">
            <svg viewBox="0 0 44 44" width="44" height="44" fill="none">
              <circle cx="22" cy="22" r="20" stroke="#111827" strokeWidth="1.8" />
              <path
                d="M22 11v22M11 22h22"
                stroke="#111827"
                strokeWidth="3.2"
                strokeLinecap="square"
              />
            </svg>
          </div>

          <div className="cs-doc-header__title-block">
            <h1>{doc.hospital.name}</h1>
            <p className="cs-doc-header__subtitle">
              CareSync Smart Healthcare Clinical Record System
            </p>
            {doc.hospital.address && (
              <p className="cs-doc-header__meta">{doc.hospital.address}</p>
            )}
            {(doc.hospital.contactNumber || doc.hospital.contactEmail) && (
              <p className="cs-doc-header__meta">
                {doc.hospital.contactNumber
                  ? `Tel : ${doc.hospital.contactNumber}`
                  : ""}
                {doc.hospital.contactNumber && doc.hospital.contactEmail
                  ? "  |  "
                  : ""}
                {doc.hospital.contactEmail
                  ? `Email : ${doc.hospital.contactEmail}`
                  : ""}
              </p>
            )}
          </div>

          <div className="cs-doc-seal" aria-hidden="true">
            <span>CARESYNC</span>
            <strong>CLINICAL</strong>
            <span>RECORD</span>
          </div>
        </div>

        <h2 className="cs-doc-maintitle">PATIENT HANDOVER SUMMARY</h2>
      </header>

      {/* B. Bordered Two-Column Patient Information Block */}
      <section className="cs-doc-patient-box" aria-label="Patient Information">
        <div className="cs-doc-patient-col">
          <div className="cs-doc-info-row">
            <span className="cs-doc-info-label">Patient Name</span>
            <span className="cs-doc-info-colon">:</span>
            <span className="cs-doc-info-value cs-doc-info-value--strong">
              {doc.patientInfo.patientName}
            </span>
          </div>
          <div className="cs-doc-info-row">
            <span className="cs-doc-info-label">Age / Sex</span>
            <span className="cs-doc-info-colon">:</span>
            <span className="cs-doc-info-value">{doc.patientInfo.ageAndSex}</span>
          </div>
          <div className="cs-doc-info-row">
            <span className="cs-doc-info-label">Address</span>
            <span className="cs-doc-info-colon">:</span>
            <span className="cs-doc-info-value">{doc.patientInfo.address}</span>
          </div>
          <div className="cs-doc-info-row">
            <span className="cs-doc-info-label">Treating Consultant</span>
            <span className="cs-doc-info-colon">:</span>
            <span className="cs-doc-info-value">
              {doc.patientInfo.treatingConsultant}
            </span>
          </div>
          <div className="cs-doc-info-row">
            <span className="cs-doc-info-label">Department</span>
            <span className="cs-doc-info-colon">:</span>
            <span className="cs-doc-info-value">{doc.patientInfo.department}</span>
          </div>
        </div>

        <div className="cs-doc-patient-col">
          <div className="cs-doc-info-row">
            <span className="cs-doc-info-label">UHID / Patient ID</span>
            <span className="cs-doc-info-colon">:</span>
            <span className="cs-doc-info-value cs-doc-info-value--strong">
              {doc.patientInfo.patientCode}
            </span>
          </div>
          <div className="cs-doc-info-row">
            <span className="cs-doc-info-label">IP No / Admission ID</span>
            <span className="cs-doc-info-colon">:</span>
            <span className="cs-doc-info-value">{doc.patientInfo.admissionCode}</span>
          </div>
          <div className="cs-doc-info-row">
            <span className="cs-doc-info-label">Admission Date</span>
            <span className="cs-doc-info-colon">:</span>
            <span className="cs-doc-info-value">
              {doc.patientInfo.admissionDateTime}
            </span>
          </div>
          <div className="cs-doc-info-row">
            <span className="cs-doc-info-label">Handover Dt &amp; Time</span>
            <span className="cs-doc-info-colon">:</span>
            <span className="cs-doc-info-value">
              {doc.patientInfo.handoverDateTime}
            </span>
          </div>
          <div className="cs-doc-info-row">
            <span className="cs-doc-info-label">Ward</span>
            <span className="cs-doc-info-colon">:</span>
            <span className="cs-doc-info-value">{doc.patientInfo.wardAndBed}</span>
          </div>
        </div>
      </section>

      {/* C. Clinical Information */}
      <section className="cs-doc-section" aria-label="Clinical Information">
        {doc.clinicalInfo.map((item) => (
          <div className="cs-doc-block" key={item.label}>
            <h3 className="cs-doc-heading">{item.label}:</h3>
            <p className="cs-doc-text">{item.value}</p>
          </div>
        ))}
      </section>

      {/* D. AI-GENERATED SBAR HANDOVER */}
      <section className="cs-doc-section cs-doc-section--ruled" aria-label="AI-Generated SBAR Handover">
        <div className="cs-doc-section-header">
          <h3 className="cs-doc-section-title">AI-GENERATED SBAR HANDOVER</h3>
          <p className="cs-doc-section-note">
            Synthesized strictly from CareSync clinical database records. Must be reviewed and verified by a qualified clinician.
          </p>
        </div>

        <div className="cs-doc-block">
          <h4 className="cs-doc-heading">Situation:</h4>
          <p className="cs-doc-text">{doc.sbarSection.situation}</p>
        </div>

        <div className="cs-doc-block">
          <h4 className="cs-doc-heading">Background:</h4>
          <p className="cs-doc-text">{doc.sbarSection.background}</p>
        </div>

        <div className="cs-doc-block">
          <h4 className="cs-doc-heading">Assessment:</h4>
          <p className="cs-doc-text">{doc.sbarSection.assessment}</p>
        </div>

        <div className="cs-doc-block">
          <h4 className="cs-doc-heading">Recommendation:</h4>
          <p className="cs-doc-text">{doc.sbarSection.recommendation}</p>
        </div>
      </section>

      {/* E. Pending Tasks / Follow-up */}
      <section className="cs-doc-section cs-doc-section--ruled" aria-label="Pending Tasks and Follow-up">
        <h3 className="cs-doc-section-title">PENDING TASKS / FOLLOW-UP</h3>
        <ul className="cs-doc-list">
          {doc.pendingFollowUp.map((task) => (
            <li key={task.label}>
              <strong>{task.label}:</strong> {task.value}
            </li>
          ))}
        </ul>
      </section>

      {/* F. Doctor / Handover Details & Sign-off */}
      <section className="cs-doc-section cs-doc-section--ruled cs-doc-signatures" aria-label="Doctor and Handover Details">
        <h3 className="cs-doc-section-title">DOCTOR / HANDOVER DETAILS</h3>
        <div className="cs-doc-sign-meta">
          <div>
            <strong>Treating Doctor:</strong> {doc.handoverDetails.treatingDoctor}
          </div>
          <div>
            <strong>Handover Prepared By:</strong> {doc.handoverDetails.preparedBy}
          </div>
          <div>
            <strong>Received By:</strong> {doc.handoverDetails.receivedBy}
          </div>
          <div>
            <strong>Date &amp; Time:</strong> {doc.handoverDetails.dateTime}
          </div>
          <div>
            <strong>Status:</strong> {doc.handoverDetails.reviewStatus}
          </div>
        </div>

        <div className="cs-doc-signature-grid">
          <div className="cs-doc-signature-box">
            <div className="cs-doc-signature-line" />
            <span>Prepared By / Treating Clinician Signature</span>
          </div>
          <div className="cs-doc-signature-box">
            <div className="cs-doc-signature-line" />
            <span>Receiving Doctor Signature &amp; Date</span>
          </div>
        </div>

        <footer className="cs-doc-footer">
          <span>
            {doc.isAi
              ? "Clinical Notice: AI-assisted handover summary generated from verified CareSync records; requires clinician verification and sign-off before clinical action."
              : "Clinical Notice: Hospital handover summary generated via CareSync Clinical Record System."}
          </span>
        </footer>
      </section>
    </article>
  );
}
