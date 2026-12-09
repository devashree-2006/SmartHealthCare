const mongoose = require("mongoose");
const Patient = require("../models/Patient");
const Doctor = require("../models/Doctor");
const Staff = require("../models/Staff");
const Bed = require("../models/Bed");
const Ward = require("../models/Ward");
const Department = require("../models/Department");
const Admission = require("../models/Admission");
const Appointment = require("../models/Appointment");
const MedicalRecord = require("../models/MedicalRecord");
const Prescription = require("../models/Prescription");
const Handover = require("../models/Handover");
const StaffHandover = require("../models/StaffHandover");
const Referral = require("../models/Referral");
const Hospital = require("../models/Hospital");
const ManualAlert = require("../models/ManualAlert");
const EmergencyAlert = require("../models/EmergencyAlert");
const {
  GeminiServiceError,
  generateStructuredJson,
} = require("../services/geminiService");

const cleanText = (val, maxLen = 500) =>
  typeof val === "string" ? val.trim().slice(0, maxLen) : "";

const orNotRecorded = (val, maxLen = 600) => {
  const cleaned = cleanText(val, maxLen);
  if (!cleaned || /^none recorded$/i.test(cleaned) || /^not specified$/i.test(cleaned)) {
    return "Not recorded";
  }
  return cleaned;
};

const formatIstDateTime = (dateInput) => {
  if (!dateInput) return "Not recorded";
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "Not recorded";
  return `${d.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })} IST`;
};

const asStringArray = (val, fallback = []) =>
  Array.isArray(val)
    ? val.map((v) => String(v || "").trim()).filter(Boolean).slice(0, 8)
    : fallback;

const handleAiError = (res, error, fallbackMessage) => {
  if (error instanceof GeminiServiceError) {
    return res.status(error.statusCode).json({
      message: error.message,
      code: error.code,
      aiGenerated: false,
    });
  }
  console.error("AI Controller Error:", error?.message || error);
  return res.status(500).json({
    message: fallbackMessage || "Unable to process AI request.",
    code: "AI_SERVER_ERROR",
    aiGenerated: false,
  });
};

// Feature 1: AI-Assisted Patient Handover Draft (Doctor / Staff / Admin)
exports.generateHandoverDraft = async (req, res) => {
  try {
    const { patientId, shiftFrom, shiftTo, existingNotes } = req.body || {};

    if (!patientId || !mongoose.isValidObjectId(patientId)) {
      return res.status(400).json({
        message: "A valid patientId is required to generate an AI handover draft.",
      });
    }

    const { role, id: actorId } = req.session.user;

    // Enforce doctor-patient scoping so doctors can only draft handovers for linked patients
    if (role === "doctor") {
      const [hasAppt, hasAdm, hasRecord, hasRx, hasHandover] = await Promise.all([
        Appointment.exists({ patientId, doctorId: actorId }),
        Admission.exists({ patientId, attendingDoctorId: actorId }),
        MedicalRecord.exists({ patientId, doctorId: actorId }),
        Prescription.exists({ patientId, doctorId: actorId }),
        Handover.exists({
          patientId,
          $or: [{ doctorId: actorId }, { "sharedWith.doctorId": actorId }],
        }),
      ]);
      if (!hasAppt && !hasAdm && !hasRecord && !hasRx && !hasHandover) {
        return res.status(403).json({
          message:
            "Access denied: this patient is not currently linked to your clinical care.",
        });
      }
    }

    const patient = await Patient.findById(patientId).select(
      "patientCode fullName age gender address bloodGroup medicalHistory"
    );
    if (!patient) {
      return res.status(404).json({ message: "Patient not found." });
    }

    const [
      admissions,
      medicalRecords,
      prescriptions,
      doctorHandovers,
      staffHandovers,
      openAppointments,
      actorDoctor,
      actorStaff,
      internalHospital,
    ] = await Promise.all([
      Admission.find({ patientId })
        .populate("wardId", "name wardCode wardType")
        .populate("departmentId", "name code")
        .populate("attendingDoctorId", "name doctorCode specialization departmentId")
        .sort({ admittedAt: -1 })
        .limit(3)
        .lean(),
      MedicalRecord.find({ patientId })
        .populate("doctorId", "name specialization")
        .populate("departmentId", "name code")
        .sort({ recordedAt: -1, createdAt: -1 })
        .limit(8)
        .lean(),
      Prescription.find({ patientId })
        .populate("doctorId", "name specialization")
        .sort({ prescribedAt: -1, createdAt: -1 })
        .limit(6)
        .lean(),
      Handover.find({ patientId })
        .populate("doctorId", "name doctorCode specialization")
        .sort({ createdAt: -1 })
        .limit(3)
        .lean(),
      StaffHandover.find({ patientId }).sort({ createdAt: -1 }).limit(3).lean(),
      Appointment.find({
        patientId,
        status: { $in: ["Waiting", "Confirmed"] },
      })
        .populate("doctorId", "name specialization departmentId")
        .sort({ appointmentDate: 1 })
        .limit(3)
        .lean(),
      role === "doctor"
        ? Doctor.findById(actorId).select("name doctorCode specialization").lean()
        : Promise.resolve(null),
      role === "staff"
        ? Staff.findById(actorId).select("name staffId role").lean()
        : Promise.resolve(null),
      Hospital.findOne({ isInternal: true, isActive: true })
        .select("name address location contactNumber contactEmail")
        .lean()
        .then(
          (doc) =>
            doc ||
            Hospital.findOne({ isActive: true })
              .select("name address location contactNumber contactEmail")
              .lean()
        ),
    ]);

    const activeAdmission =
      admissions.find((adm) => adm.status === "Admitted") || admissions[0] || null;
    const activePrescriptions = prescriptions.filter(
      (rx) => rx.status === "Active"
    );
    const latestVitalRecord = medicalRecords.find(
      (rec) =>
        rec.vitals &&
        (rec.vitals.bloodPressure ||
          rec.vitals.heartRate ||
          rec.vitals.temperature ||
          rec.vitals.oxygenSaturation)
    );
    const formattedLatestVitals = latestVitalRecord?.vitals
      ? [
          latestVitalRecord.vitals.bloodPressure
            ? `BP: ${latestVitalRecord.vitals.bloodPressure}`
            : null,
          latestVitalRecord.vitals.heartRate
            ? `HR: ${latestVitalRecord.vitals.heartRate}`
            : null,
          latestVitalRecord.vitals.temperature
            ? `Temp: ${latestVitalRecord.vitals.temperature}`
            : null,
          latestVitalRecord.vitals.oxygenSaturation
            ? `SpO2: ${latestVitalRecord.vitals.oxygenSaturation}`
            : null,
        ]
          .filter(Boolean)
          .join(" | ")
      : "Not recorded";

    const hasAnyClinicalData = Boolean(
      patient.medicalHistory?.trim() ||
        admissions.length ||
        medicalRecords.length ||
        prescriptions.length ||
        doctorHandovers.length ||
        staffHandovers.length ||
        openAppointments.length ||
        cleanText(existingNotes, 300)
    );

    const assignedDoctorObj =
      activeAdmission?.attendingDoctorId ||
      medicalRecords[0]?.doctorId ||
      prescriptions[0]?.doctorId ||
      openAppointments[0]?.doctorId ||
      null;
    const departmentName =
      activeAdmission?.departmentId?.name ||
      medicalRecords.find((rec) => rec.departmentName || rec.departmentId?.name)
        ?.departmentId?.name ||
      medicalRecords.find((rec) => rec.departmentName)?.departmentName ||
      "Not recorded";

    const handoverTimestampIst = formatIstDateTime(new Date());
    const ageLabel =
      patient.age !== undefined && patient.age !== null
        ? `${patient.age} Years`
        : "Not Available";
    const genderLabel = patient.gender || "Not Available";
    const ageAndSexLabel =
      ageLabel !== "Not Available" && genderLabel !== "Not Available"
        ? `${ageLabel} / ${genderLabel}`
        : ageLabel !== "Not Available"
        ? ageLabel
        : genderLabel;
    const assignedDoctorLabel = assignedDoctorObj?.name
      ? `${assignedDoctorObj.name}${
          assignedDoctorObj.specialization
            ? ` (${assignedDoctorObj.specialization})`
            : ""
        }`
      : "Not Available";

    const hospitalInfo = {
      name: internalHospital?.name || "CareSync Hospital",
      address:
        cleanText(internalHospital?.address, 200) ||
        cleanText(internalHospital?.location, 160) ||
        "",
      contactNumber: cleanText(internalHospital?.contactNumber, 60) || "",
      contactEmail: cleanText(internalHospital?.contactEmail, 100) || "",
    };

    const patientInformation = {
      patientName: patient.fullName || "Not Available",
      patientCode: patient.patientCode || patient._id?.toString() || "Not Available",
      age: ageLabel,
      gender: genderLabel,
      ageAndSex: ageAndSexLabel,
      address: cleanText(patient.address, 220) || "Not Available",
      admissionCode: activeAdmission?.admissionCode || "Not Available",
      department: departmentName !== "Not recorded" ? departmentName : "Not Available",
      assignedDoctor: assignedDoctorLabel,
      admissionDateTime: activeAdmission?.admittedAt
        ? formatIstDateTime(activeAdmission.admittedAt)
        : "Not Available",
      handoverDateTime: handoverTimestampIst,
      wardAndBed: activeAdmission
        ? `${activeAdmission.wardId?.name || "Ward Unassigned"} · Bed ${
            activeAdmission.bedNumber || "Not Available"
          }`
        : "Not Available",
    };

    const handedOverByName = actorDoctor?.name
      ? `${actorDoctor.name}${
          actorDoctor.doctorCode ? ` (${actorDoctor.doctorCode})` : ""
        }`
      : actorStaff?.name
      ? `${actorStaff.name}${actorStaff.staffId ? ` (${actorStaff.staffId})` : ""}`
      : role === "admin"
      ? "Hospital Administrator"
      : "Assigned Clinician";

    const investigationRecords = medicalRecords.filter((rec) =>
      ["Lab Report", "Imaging"].includes(rec.recordType)
    );

    // Strictly minimized & de-identified context (no fullName, email, phone, address, or _id)
    const anonymizedContext = {
      patientRef: patient.patientCode || "PAT-DEIDENTIFIED",
      demographics: {
        age: patient.age ?? null,
        gender: patient.gender || "Not recorded",
        bloodGroup: patient.bloodGroup || "Not recorded",
        department: departmentName,
      },
      recordedMedicalHistory: cleanText(patient.medicalHistory, 600) || "Not recorded",
      shiftContext: {
        fromShift: cleanText(shiftFrom, 40) || "Current shift",
        toShift: cleanText(shiftTo, 40) || "Incoming shift",
        clinicianDraftNotes: cleanText(existingNotes, 500) || "Not recorded",
      },
      admissionStatus: activeAdmission
        ? {
            status: activeAdmission.status,
            priority: activeAdmission.priority,
            department: activeAdmission.departmentId?.name || "Not recorded",
            ward: activeAdmission.wardId?.name || "Not recorded",
            wardType: activeAdmission.wardId?.wardType || "Not recorded",
            bedNumber: activeAdmission.bedNumber || "Not recorded",
            admittedAt: activeAdmission.admittedAt
              ? formatIstDateTime(activeAdmission.admittedAt)
              : "Not recorded",
            reasonForAdmission:
              cleanText(activeAdmission.admissionReason, 280) || "Not recorded",
            diagnosis: cleanText(activeAdmission.diagnosis, 280) || "Not recorded",
            historyNotes: (activeAdmission.history || [])
              .slice(-4)
              .map((item) => ({
                status: item.status,
                note: cleanText(item.note, 180),
                timestamp: formatIstDateTime(item.timestamp),
              })),
          }
        : null,
      latestVitals: formattedLatestVitals,
      recentMedicalRecords: medicalRecords.map((rec) => ({
        type: rec.recordType,
        title: cleanText(rec.title, 120),
        diagnosis: cleanText(rec.diagnosis, 200) || "Not recorded",
        summary: cleanText(rec.summary, 350),
        details: cleanText(rec.details, 350),
        vitals: rec.vitals || null,
        recordedAt: rec.recordedAt ? formatIstDateTime(rec.recordedAt) : "Not recorded",
      })),
      investigationReports: investigationRecords.map((rec) => ({
        type: rec.recordType,
        title: cleanText(rec.title, 120),
        summary: cleanText(rec.summary, 300),
        details: cleanText(rec.details, 300),
        recordedAt: rec.recordedAt ? formatIstDateTime(rec.recordedAt) : "Not recorded",
      })),
      prescriptions: prescriptions.map((rx) => ({
        status: rx.status,
        diagnosis: cleanText(rx.diagnosis, 200),
        medications: (rx.medications || []).map((m) => ({
          name: cleanText(m.name, 80),
          dosage: cleanText(m.dosage, 40),
          frequency: cleanText(m.frequency, 40),
          duration: cleanText(m.duration, 40),
          instructions: cleanText(m.instructions, 80),
        })),
        notes: cleanText(rx.notes, 200),
      })),
      priorDoctorHandovers: doctorHandovers.map((h) => ({
        condition: cleanText(h.condition, 180),
        treatment: cleanText(h.treatment, 240),
        followUp: cleanText(h.followUp, 240),
        notes: cleanText(h.notes, 220),
      })),
      priorStaffHandovers: staffHandovers.map((h) => ({
        condition: h.condition,
        ward: cleanText(h.ward, 80),
        status: h.status,
        notes: cleanText(h.notes, 220),
      })),
      upcomingAppointments: openAppointments.map((a) => ({
        date: a.appointmentDate,
        time: a.appointmentTime,
        type: a.type,
        status: a.status,
        reason: cleanText(a.reason, 120),
      })),
    };

    const systemInstruction = [
      "You are a senior clinical handover assistant inside the CareSync Hospital Management System.",
      "Generate a thorough, formal, hospital-grade clinical handover summary using ONLY the provided de-identified CareSync database JSON.",
      "CRITICAL SAFETY RULES:",
      "1. NEVER invent, guess, or extrapolate diagnoses, allergies, past surgeries, vitals, systemic examination findings, lab/imaging results, medications, or tasks that are not explicitly present in the provided JSON.",
      "2. For ANY clinical section or sub-item not present in the JSON (e.g., systemic examination, allergies, or previous surgeries if absent), you MUST write 'Not recorded'.",
      "3. Use formal hospital clinical documentation prose (like an inpatient clinical handover / discharge sheet), NOT conversational or chatbot phrasing.",
      "4. This report is an AI-assisted draft and must be reviewed and approved by a qualified clinician before saving.",
      "Return ONLY valid JSON matching this exact structure:",
      JSON.stringify({
        clinicalInformation: {
          finalDiagnosis: "string",
          allergies: "string",
          chiefComplaints: "string",
          generalExaminationAndVitals: "string",
          systemicExamination: "string",
          labInvestigations: "string",
          otherInvestigations: "string",
          treatmentAndHospitalCourse: "string",
        },
        situation: {
          currentCondition: "string",
          primaryDiagnosis: "string",
          reasonForAdmission: "string",
          clinicalStatus: "Stable | Critical | Under Observation | Guarded | Recovered",
        },
        background: {
          medicalHistory: "string",
          knownAllergies: "string",
          previousSurgeries: "string",
          currentMedications: "string",
          investigationReports: "string",
        },
        assessment: {
          latestVitals: "string",
          clinicalObservations: "string",
          testResults: "string",
          conditionChanges: "string",
          pendingInvestigations: "string",
        },
        recommendation: {
          treatmentAndMedications: "string",
          pendingTestsAndProcedures: "string",
          followUpRequirements: "string",
          monitoringInstructions: "string",
          nextShiftTasks: "string",
        },
        importantObservations: ["string"],
        pendingTasks: ["string"],
        recommendedShiftCondition: "Stable | Critical | Under Observation",
      }),
    ].join("\n");

    const aiResult = await generateStructuredJson({
      systemInstruction,
      userPrompt: JSON.stringify(anonymizedContext),
      temperature: 0.15,
      maxOutputTokens: 2500,
    });

    const raw = aiResult.data || {};
    const rawClinical = raw.clinicalInformation || {};
    const rawSituation = raw.situation || {};
    const rawBackground = raw.background || {};
    const rawAssessment = raw.assessment || {};
    const rawRecommendation = raw.recommendation || {};

    const activeMedText =
      activePrescriptions.length > 0
        ? activePrescriptions
            .flatMap((rx) =>
              (rx.medications || []).map(
                (m) => `${m.name} (${m.dosage}, ${m.frequency}, ${m.duration})`
              )
            )
            .join("; ")
        : "Not recorded";

    const situation = {
      currentCondition: orNotRecorded(
        rawSituation.currentCondition,
        500
      ),
      primaryDiagnosis: orNotRecorded(
        rawSituation.primaryDiagnosis || activeAdmission?.diagnosis,
        400
      ),
      reasonForAdmission: orNotRecorded(
        rawSituation.reasonForAdmission || activeAdmission?.admissionReason,
        400
      ),
      clinicalStatus: orNotRecorded(
        rawSituation.clinicalStatus ||
          (activeAdmission?.priority === "Critical"
            ? "Critical"
            : activeAdmission
            ? "Under Observation"
            : "Stable"),
        120
      ),
    };

    const background = {
      medicalHistory: orNotRecorded(
        rawBackground.medicalHistory || patient.medicalHistory,
        700
      ),
      knownAllergies: orNotRecorded(rawBackground.knownAllergies, 400),
      previousSurgeries: orNotRecorded(rawBackground.previousSurgeries, 400),
      currentMedications: orNotRecorded(
        rawBackground.currentMedications || activeMedText,
        700
      ),
      investigationReports: orNotRecorded(
        rawBackground.investigationReports,
        600
      ),
    };

    const assessment = {
      latestVitals:
        formattedLatestVitals !== "Not recorded"
          ? orNotRecorded(rawAssessment.latestVitals || formattedLatestVitals, 400)
          : orNotRecorded(rawAssessment.latestVitals, 400),
      clinicalObservations: orNotRecorded(
        rawAssessment.clinicalObservations,
        700
      ),
      testResults: orNotRecorded(rawAssessment.testResults, 600),
      conditionChanges: orNotRecorded(rawAssessment.conditionChanges, 500),
      pendingInvestigations: orNotRecorded(
        rawAssessment.pendingInvestigations,
        500
      ),
    };

    const recommendation = {
      treatmentAndMedications: orNotRecorded(
        rawRecommendation.treatmentAndMedications || activeMedText,
        700
      ),
      pendingTestsAndProcedures: orNotRecorded(
        rawRecommendation.pendingTestsAndProcedures,
        500
      ),
      followUpRequirements: orNotRecorded(
        rawRecommendation.followUpRequirements,
        600
      ),
      monitoringInstructions: orNotRecorded(
        rawRecommendation.monitoringInstructions,
        600
      ),
      nextShiftTasks: orNotRecorded(rawRecommendation.nextShiftTasks, 600),
    };

    const labRecordSummaries = medicalRecords
      .filter((r) => r.recordType === "Lab Report")
      .map((r) => `${r.title}: ${r.summary}`)
      .join("; ");
    const otherRecordSummaries = medicalRecords
      .filter((r) => ["Imaging", "Other"].includes(r.recordType))
      .map((r) => `${r.title}: ${r.summary}`)
      .join("; ");

    const clinicalInformation = {
      consultantName: assignedDoctorLabel,
      finalDiagnosis: orNotRecorded(
        rawClinical.finalDiagnosis ||
          situation.primaryDiagnosis ||
          activeAdmission?.diagnosis,
        450
      ),
      allergies: orNotRecorded(
        rawClinical.allergies || background.knownAllergies,
        350
      ),
      chiefComplaints: orNotRecorded(
        rawClinical.chiefComplaints ||
          activeAdmission?.admissionReason ||
          openAppointments[0]?.reason,
        500
      ),
      generalExaminationAndVitals:
        formattedLatestVitals !== "Not recorded"
          ? orNotRecorded(
              rawClinical.generalExaminationAndVitals || formattedLatestVitals,
              500
            )
          : orNotRecorded(rawClinical.generalExaminationAndVitals, 500),
      systemicExamination: orNotRecorded(rawClinical.systemicExamination, 500),
      labInvestigations: orNotRecorded(
        rawClinical.labInvestigations || labRecordSummaries,
        700
      ),
      otherInvestigations: orNotRecorded(
        rawClinical.otherInvestigations || otherRecordSummaries,
        700
      ),
      treatmentAndHospitalCourse: orNotRecorded(
        rawClinical.treatmentAndHospitalCourse ||
          recommendation.treatmentAndMedications ||
          activeMedText,
        900
      ),
    };

    const handoverDetails = {
      treatingDoctor: assignedDoctorLabel,
      handedOverBy: handedOverByName,
      receivedBy: "Pending assignment",
      handoverDateTime: handoverTimestampIst,
      reviewStatus: "AI Draft – Pending Clinician Review & Approval",
    };

    const sbar = {
      hospitalInfo,
      patientInformation,
      clinicalInformation,
      situation,
      background,
      assessment,
      recommendation,
      handoverDetails,
    };

    const condition =
      situation.currentCondition !== "Not recorded"
        ? situation.currentCondition
        : hasAnyClinicalData
        ? "Not recorded"
        : "No clinical records documented yet in CareSync";
    const ongoingTreatment = recommendation.treatmentAndMedications;
    const importantObservations = asStringArray(raw.importantObservations, [
      assessment.latestVitals !== "Not recorded"
        ? `Latest vitals: ${assessment.latestVitals}`
        : "Vital signs: Not recorded",
      assessment.clinicalObservations !== "Not recorded"
        ? assessment.clinicalObservations
        : hasAnyClinicalData
        ? "Review full chart prior to shift sign-off."
        : "No prior medical records, admissions, or prescriptions recorded in CareSync.",
    ]);
    const pendingTasks = asStringArray(raw.pendingTasks, [
      recommendation.nextShiftTasks !== "Not recorded"
        ? recommendation.nextShiftTasks
        : "Verify ongoing monitoring requirements at shift check-in.",
    ]);
    const followUpSummary =
      recommendation.followUpRequirements !== "Not recorded"
        ? recommendation.followUpRequirements
        : pendingTasks.join("; ");
    const allowedShiftCond = ["Stable", "Critical", "Under Observation"];
    const recommendedShiftCondition = allowedShiftCond.includes(
      raw.recommendedShiftCondition
    )
      ? raw.recommendedShiftCondition
      : activeAdmission?.priority === "Critical"
      ? "Critical"
      : activeAdmission
      ? "Under Observation"
      : "Stable";

    return res.status(200).json({
      aiGenerated: true,
      format: "SBAR",
      disclaimer:
        "AI-generated SBAR handover draft based strictly on de-identified CareSync database records. Must be reviewed, edited if needed, and approved by a qualified healthcare professional before saving.",
      model: aiResult.model,
      generatedAt: new Date().toISOString(),
      hasClinicalData: hasAnyClinicalData,
      patientContext: {
        patientId: patient._id,
        patientCode: patientInformation.patientCode,
        patientName: patient.fullName,
        ward: activeAdmission?.wardId?.name || "Not recorded",
        bedNumber: activeAdmission?.bedNumber || "Not recorded",
        department: departmentName,
        recordsCount: medicalRecords.length,
        activePrescriptionsCount: activePrescriptions.length,
        admissionsCount: admissions.length,
      },
      draft: {
        condition,
        ongoingTreatment,
        importantObservations,
        pendingTasks,
        followUpSummary,
        recommendedShiftCondition,
        sbar,
      },
    });
  } catch (error) {
    return handleAiError(
      res,
      error,
      "Unable to generate AI handover summary. You can still write and save a manual handover."
    );
  }
};

// Shared internal builder for hospital operational facts (zero PII)
async function collectOperationalFacts() {
  const [
    beds,
    admissions,
    staffList,
    doctors,
    appointments,
    departments,
    wards,
    referrals,
    manualAlertsCount,
    emergencyAlertsCount,
  ] = await Promise.all([
    Bed.find().select("type status wardId").lean(),
    Admission.find()
      .select("status priority departmentId wardId admittedAt dischargedAt")
      .lean(),
    Staff.find().select("role department status").lean(),
    Doctor.find({ isActive: { $ne: false } })
      .populate("departmentId", "name code")
      .select("specialization departmentId")
      .lean(),
    Appointment.find().select("status appointmentDate doctorId").lean(),
    Department.find({ isActive: { $ne: false } }).select("name code").lean(),
    Ward.find({ isActive: { $ne: false } })
      .select("name wardCode wardType capacity")
      .lean(),
    Referral.find().select("status requiredBedCategory").lean(),
    ManualAlert.countDocuments({ status: "Active" }),
    EmergencyAlert.countDocuments({ status: { $in: ["Active", "Acknowledged"] } }),
  ]);

  const totalBeds = beds.length;
  const occupiedBeds = beds.filter((b) => b.status === "Occupied").length;
  const availableBeds = beds.filter((b) => b.status === "Available").length;
  const maintenanceBeds = beds.filter((b) => b.status === "Maintenance").length;
  const operationalBeds = Math.max(0, totalBeds - maintenanceBeds);
  const occupancyRatePct = operationalBeds
    ? Math.round((occupiedBeds / operationalBeds) * 100)
    : 0;

  const bedByCategory = ["General", "ICU", "Private", "Emergency"].map((type) => {
    const group = beds.filter((b) => b.type === type);
    const occ = group.filter((b) => b.status === "Occupied").length;
    const avail = group.filter((b) => b.status === "Available").length;
    const maint = group.filter((b) => b.status === "Maintenance").length;
    const cap = Math.max(0, group.length - maint);
    return {
      category: type,
      total: group.length,
      occupied: occ,
      available: avail,
      maintenance: maint,
      occupancyPct: cap ? Math.round((occ / cap) * 100) : 0,
    };
  });

  const activeAdmissions = admissions.filter((a) => a.status === "Admitted");
  const dischargedAdmissions = admissions.filter(
    (a) => a.status === "Discharged"
  );
  const admissionPriority = {
    Routine: activeAdmissions.filter((a) => a.priority === "Routine").length,
    Urgent: activeAdmissions.filter((a) => a.priority === "Urgent").length,
    Critical: activeAdmissions.filter((a) => a.priority === "Critical").length,
  };

  const onDutyStaff = staffList.filter((s) => s.status === "On Duty").length;
  const appointmentCounts = {
    Waiting: appointments.filter((a) => a.status === "Waiting").length,
    Confirmed: appointments.filter((a) => a.status === "Confirmed").length,
    Completed: appointments.filter((a) => a.status === "Completed").length,
    Cancelled: appointments.filter((a) => a.status === "Cancelled").length,
    Rejected: appointments.filter((a) => a.status === "Rejected").length,
  };

  const deptDoctorCounts = {};
  for (const doc of doctors) {
    const deptName = doc.departmentId?.name || doc.specialization || "General";
    deptDoctorCounts[deptName] = (deptDoctorCounts[deptName] || 0) + 1;
  }

  const wardBreakdown = wards.map((w) => {
    const wardBeds = beds.filter(
      (b) => b.wardId && b.wardId.toString() === w._id.toString()
    );
    const occ = wardBeds.filter((b) => b.status === "Occupied").length;
    const avail = wardBeds.filter((b) => b.status === "Available").length;
    return {
      ward: w.name,
      wardType: w.wardType,
      registeredBeds: wardBeds.length,
      occupied: occ,
      available: avail,
      occupancyPct: wardBeds.length ? Math.round((occ / wardBeds.length) * 100) : 0,
    };
  });

  return {
    capturedAt: new Date().toISOString(),
    beds: {
      total: totalBeds,
      occupied: occupiedBeds,
      available: availableBeds,
      maintenance: maintenanceBeds,
      occupancyRatePct,
      byCategory: bedByCategory,
    },
    admissions: {
      totalRecorded: admissions.length,
      active: activeAdmissions.length,
      discharged: dischargedAdmissions.length,
      activePriorityBreakdown: admissionPriority,
    },
    staff: {
      total: staffList.length,
      onDuty: onDutyStaff,
      offDuty: Math.max(0, staffList.length - onDutyStaff),
      dutyCoveragePct: staffList.length
        ? Math.round((onDutyStaff / staffList.length) * 100)
        : 0,
    },
    doctors: {
      activeCount: doctors.length,
      activeDepartments: departments.length,
      byDepartment: deptDoctorCounts,
    },
    appointments: {
      total: appointments.length,
      ...appointmentCounts,
    },
    referrals: {
      total: referrals.length,
      pending: referrals.filter((r) => r.status === "Pending").length,
      accepted: referrals.filter((r) => r.status === "Accepted").length,
      completed: referrals.filter((r) => r.status === "Completed").length,
    },
    alerts: {
      activeManualAlerts: manualAlertsCount,
      openEmergencyAlerts: emergencyAlertsCount,
    },
    wards: wardBreakdown,
  };
}

// Feature 2: AI Admin Operational Insights (Admin only)
exports.generateAdminOperationalInsights = async (req, res) => {
  try {
    const factsSnapshot = await collectOperationalFacts();

    const systemInstruction = [
      "You are a hospital operations analyst assistant for CareSync Hospital Management.",
      "Analyze ONLY the provided anonymized, aggregate operational statistics JSON.",
      "CRITICAL RULES:",
      "1. Never invent statistics, patient counts, incidents, or external trends not in the JSON.",
      "2. Distinguish clearly between observed shortages/bottlenecks vs practical administrative suggestions.",
      "3. Keep every bullet concrete, grounded in exact numbers from the snapshot, and concise.",
      "Return ONLY valid JSON with exact keys:",
      '{ "executiveSummary": string, "resourceShortages": string[], "unusualWorkloads": string[], "bottlenecks": string[], "recommendations": string[] }',
    ].join("\n");

    const aiResult = await generateStructuredJson({
      systemInstruction,
      userPrompt: JSON.stringify(factsSnapshot),
      temperature: 0.2,
      maxOutputTokens: 2048,
    });

    const raw = aiResult.data || {};
    return res.status(200).json({
      aiGenerated: true,
      disclaimer:
        "AI-generated operational analysis derived from live anonymized CareSync aggregates. Treat recommendations as advisory only.",
      model: aiResult.model,
      generatedAt: new Date().toISOString(),
      factsSnapshot: {
        totalBeds: factsSnapshot.beds.total,
        occupiedBeds: factsSnapshot.beds.occupied,
        occupancyRatePct: factsSnapshot.beds.occupancyRatePct,
        activeAdmissions: factsSnapshot.admissions.active,
        dischargedAdmissions: factsSnapshot.admissions.discharged,
        onDutyStaff: factsSnapshot.staff.onDuty,
        totalStaff: factsSnapshot.staff.total,
        waitingAppointments: factsSnapshot.appointments.Waiting,
        confirmedAppointments: factsSnapshot.appointments.Confirmed,
        pendingReferrals: factsSnapshot.referrals.pending,
        openEmergencyAlerts: factsSnapshot.alerts.openEmergencyAlerts,
      },
      insights: {
        executiveSummary:
          cleanText(raw.executiveSummary, 500) ||
          "Operational summary generated from live CareSync aggregates.",
        resourceShortages: asStringArray(raw.resourceShortages),
        unusualWorkloads: asStringArray(raw.unusualWorkloads),
        bottlenecks: asStringArray(raw.bottlenecks),
        recommendations: asStringArray(raw.recommendations),
      },
    });
  } catch (error) {
    return handleAiError(
      res,
      error,
      "Unable to generate AI operational insights. Live dashboard metrics remain unaffected."
    );
  }
};

// Feature 3: Transparent Bed Occupancy Forecast (Admin / Staff)
exports.getBedOccupancyForecast = async (req, res) => {
  try {
    const horizonDays = Math.min(
      14,
      Math.max(3, Number(req.query.days) || 7)
    );

    const [beds, admissions, upcomingAppointments] = await Promise.all([
      Bed.find().select("type status").lean(),
      Admission.find()
        .select("status priority admittedAt dischargedAt")
        .sort({ admittedAt: 1 })
        .lean(),
      Appointment.find({ status: { $in: ["Waiting", "Confirmed"] } })
        .select("appointmentDate status")
        .lean(),
    ]);

    const totalBeds = beds.length;
    const occupiedBeds = beds.filter((b) => b.status === "Occupied").length;
    const availableBeds = beds.filter((b) => b.status === "Available").length;
    const maintenanceBeds = beds.filter((b) => b.status === "Maintenance").length;
    const operationalCapacity = Math.max(0, totalBeds - maintenanceBeds);
    const currentOccupancyPct = operationalCapacity
      ? Math.round((occupiedBeds / operationalCapacity) * 100)
      : 0;

    const categoryBreakdown = ["General", "ICU", "Private", "Emergency"].map(
      (cat) => {
        const subset = beds.filter((b) => b.type === cat);
        const occ = subset.filter((b) => b.status === "Occupied").length;
        const avail = subset.filter((b) => b.status === "Available").length;
        const maint = subset.filter((b) => b.status === "Maintenance").length;
        const opCap = Math.max(0, subset.length - maint);
        return {
          category: cat,
          total: subset.length,
          occupied: occ,
          available: avail,
          maintenance: maint,
          occupancyPct: opCap ? Math.round((occ / opCap) * 100) : 0,
        };
      }
    );

    const daySet = new Set();
    let oldestTs = null;
    let newestTs = null;
    const dischargedRecords = [];

    for (const adm of admissions) {
      if (adm.admittedAt) {
        const d = new Date(adm.admittedAt);
        daySet.add(d.toISOString().slice(0, 10));
        const ts = d.getTime();
        if (oldestTs === null || ts < oldestTs) oldestTs = ts;
        if (newestTs === null || ts > newestTs) newestTs = ts;
      }
      if (adm.status === "Discharged" && adm.dischargedAt && adm.admittedAt) {
        const losDays =
          (new Date(adm.dischargedAt).getTime() -
            new Date(adm.admittedAt).getTime()) /
          (1000 * 60 * 60 * 24);
        if (Number.isFinite(losDays) && losDays >= 0) {
          dischargedRecords.push(losDays);
        }
      }
    }

    const distinctObservationDays = daySet.size;
    const spanDays =
      oldestTs !== null && newestTs !== null
        ? Math.max(1, Math.ceil((newestTs - oldestTs) / (1000 * 60 * 60 * 24)) + 1)
        : 0;
    const avgDailyAdmissions =
      spanDays > 0 ? Number((admissions.length / spanDays).toFixed(2)) : 0;
    const avgDailyDischarges =
      spanDays > 0
        ? Number((dischargedRecords.length / spanDays).toFixed(2))
        : 0;
    const avgLengthOfStayDays = dischargedRecords.length
      ? Number(
          (
            dischargedRecords.reduce((sum, v) => sum + v, 0) /
            dischargedRecords.length
          ).toFixed(2)
        )
      : null;

    // Strict historical sufficiency check
    const hasSufficientHistory =
      admissions.length >= 10 &&
      distinctObservationDays >= 7 &&
      dischargedRecords.length >= 5;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayIso = today.toISOString().slice(0, 10);

    const upcomingByDate = {};
    for (const appt of upcomingAppointments) {
      if (appt.appointmentDate) {
        upcomingByDate[appt.appointmentDate] =
          (upcomingByDate[appt.appointmentDate] || 0) + 1;
      }
    }

    const dailyForecast = [];
    let runningProjected = occupiedBeds;
    const netHistoricalDailyDelta = hasSufficientHistory
      ? avgDailyAdmissions - avgDailyDischarges
      : 0;

    for (let i = 1; i <= horizonDays; i++) {
      const target = new Date(today.getTime() + i * 86400000);
      const isoDate = target.toISOString().slice(0, 10);
      const scheduledAppts = upcomingByDate[isoDate] || 0;

      if (hasSufficientHistory) {
        runningProjected = Math.max(
          0,
          Math.min(operationalCapacity, runningProjected + netHistoricalDailyDelta)
        );
      } else {
        // Without sufficient discharge history, estimate conservative net movement
        // using observed occupied baseline + minimal scheduled-queue pressure (not ML)
        const conservativeQueueAdjustment =
          scheduledAppts > 0 ? Math.min(2, Math.round(scheduledAppts * 0.15)) : 0;
        runningProjected = Math.max(
          0,
          Math.min(operationalCapacity, occupiedBeds + conservativeQueueAdjustment)
        );
      }

      const projectedOcc = Math.round(runningProjected);
      const projectedAvail = Math.max(0, operationalCapacity - projectedOcc);
      const projectedRate = operationalCapacity
        ? Math.round((projectedOcc / operationalCapacity) * 100)
        : 0;

      dailyForecast.push({
        dayOffset: i,
        date: isoDate,
        label: target.toLocaleDateString("en-IN", {
          weekday: "short",
          day: "numeric",
          month: "short",
        }),
        projectedOccupiedBeds: projectedOcc,
        projectedAvailableBeds: projectedAvail,
        projectedOccupancyPct: projectedRate,
        scheduledAppointmentsOnDate: scheduledAppts,
      });
    }

    const peakDay = dailyForecast.reduce(
      (best, cur) =>
        !best || cur.projectedOccupancyPct > best.projectedOccupancyPct
          ? cur
          : best,
      null
    );

    const basis = hasSufficientHistory
      ? `Based on ${admissions.length} recorded admissions and ${dischargedRecords.length} completed discharges across ${distinctObservationDays} distinct day(s) (avg ${avgDailyAdmissions} admissions/day vs ${avgDailyDischarges} discharges/day; mean ALOS ${avgLengthOfStayDays} days).`
      : `Insufficient longitudinal discharge history in CareSync (${admissions.length} admissions across ${distinctObservationDays} day(s), ${dischargedRecords.length} completed discharges; minimum 7 distinct days and 5 discharges required for trend projection). Showing live bed baseline (${occupiedBeds}/${operationalCapacity} occupied) plus scheduled upcoming appointment load.`;

    const limitations = [
      "Deterministic capacity heuristic — NOT a trained machine-learning or ARIMA/Prophet forecasting model.",
      "Does not model seasonal surges, emergency walk-ins, or external referral inflows.",
      hasSufficientHistory
        ? "Assumes recent admission and discharge rates remain stable over the forecast window."
        : "Discharge turnover rate cannot be computed until historical inpatient discharges are recorded.",
    ];

    return res.status(200).json({
      modelType: "Deterministic Capacity & Throughput Heuristic (Non-ML)",
      generatedAt: new Date().toISOString(),
      asOfDate: todayIso,
      horizonDays,
      current: {
        totalBeds,
        operationalCapacity,
        occupiedBeds,
        availableBeds,
        maintenanceBeds,
        occupancyRatePct: currentOccupancyPct,
        byCategory: categoryBreakdown,
      },
      historySummary: {
        totalAdmissionsRecorded: admissions.length,
        activeAdmissions: admissions.filter((a) => a.status === "Admitted").length,
        dischargedCount: dischargedRecords.length,
        distinctObservationDays,
        windowSpanDays: spanDays,
        avgDailyAdmissions,
        avgDailyDischarges,
        avgLengthOfStayDays,
        upcomingQueueCount: upcomingAppointments.length,
      },
      sufficiency: {
        sufficient: hasSufficientHistory,
        status: hasSufficientHistory ? "sufficient" : "insufficient",
        message: hasSufficientHistory
          ? "Historical admission and discharge sample thresholds met for net-flow projection."
          : "Insufficient historical admission/discharge depth for reliable trend forecasting; displaying conservative capacity baseline.",
      },
      summary: {
        currentOccupancyRatePct: currentOccupancyPct,
        projectedEndOccupancyRatePct:
          dailyForecast[dailyForecast.length - 1]?.projectedOccupancyPct ??
          currentOccupancyPct,
        peakProjectedOccupancyRatePct:
          peakDay?.projectedOccupancyPct ?? currentOccupancyPct,
        peakDate: peakDay?.date || todayIso,
      },
      basis,
      limitations,
      forecast: dailyForecast,
    });
  } catch (error) {
    return handleAiError(res, error, "Unable to compute bed occupancy forecast.");
  }
};

// Feature 4: Consultation Queue & Waiting-Time Estimation (Non-ML Queue Heuristic)
exports.getWaitTimeEstimate = async (_req, res) => {
  try {
    const NOMINAL_CONSULT_MINUTES = 15;

    const [departments, doctors, openAppointments, completedCount] =
      await Promise.all([
        Department.find({ isActive: { $ne: false } }).select("name code").lean(),
        Doctor.find({ isActive: { $ne: false } })
          .select("name specialization departmentId")
          .lean(),
        Appointment.find({ status: { $in: ["Waiting", "Confirmed"] } })
          .select("doctorId status appointmentDate appointmentTime")
          .lean(),
        Appointment.countDocuments({ status: "Completed" }),
      ]);

    const doctorMap = new Map();
    for (const d of doctors) {
      doctorMap.set(d._id.toString(), d);
    }

    const byDepartment = departments.map((dept) => {
      const deptDoctors = doctors.filter(
        (d) => d.departmentId && d.departmentId.toString() === dept._id.toString()
      );
      const deptDocIds = new Set(deptDoctors.map((d) => d._id.toString()));
      const deptQueue = openAppointments.filter(
        (a) => a.doctorId && deptDocIds.has(a.doctorId.toString())
      );
      const waitingCount = deptQueue.filter((a) => a.status === "Waiting").length;
      const confirmedCount = deptQueue.filter(
        (a) => a.status === "Confirmed"
      ).length;

      const activeDocCount = deptDoctors.length;
      const loadPerDoctor = activeDocCount
        ? deptQueue.length / activeDocCount
        : deptQueue.length;
      const baseMinutes = activeDocCount
        ? Math.round(loadPerDoctor * NOMINAL_CONSULT_MINUTES)
        : 0;
      const minWaitMinutes = deptQueue.length === 0 ? 0 : Math.max(5, Math.round(baseMinutes * 0.7));
      const maxWaitMinutes =
        deptQueue.length === 0 ? 0 : Math.max(15, Math.round(baseMinutes * 1.25));

      let congestionLevel = "Low";
      if (activeDocCount === 0 && deptQueue.length > 0) congestionLevel = "High";
      else if (loadPerDoctor >= 4) congestionLevel = "High";
      else if (loadPerDoctor >= 2) congestionLevel = "Moderate";

      return {
        departmentCode: dept.code,
        departmentName: dept.name,
        activeDoctors: activeDocCount,
        waitingRequests: waitingCount,
        confirmedQueue: confirmedCount,
        totalOpenQueue: deptQueue.length,
        estimatedWaitRangeMinutes:
          activeDocCount === 0 && deptQueue.length > 0
            ? null
            : { min: minWaitMinutes, max: maxWaitMinutes },
        congestionLevel,
      };
    });

    const totalOpenQueue = openAppointments.length;
    const totalDoctors = doctors.length;
    const overallLoad = totalDoctors ? totalOpenQueue / totalDoctors : 0;
    const overallMin = totalOpenQueue === 0 ? 0 : Math.max(5, Math.round(overallLoad * NOMINAL_CONSULT_MINUTES * 0.7));
    const overallMax = totalOpenQueue === 0 ? 0 : Math.max(15, Math.round(overallLoad * NOMINAL_CONSULT_MINUTES * 1.25));

    return res.status(200).json({
      modelType: "Queue-Depth Throughput Heuristic (Non-ML)",
      generatedAt: new Date().toISOString(),
      sufficiency: {
        sufficient: totalOpenQueue > 0 && totalDoctors > 0,
        status: totalOpenQueue > 0 && totalDoctors > 0 ? "available" : "insufficient",
        message:
          totalOpenQueue > 0 && totalDoctors > 0
            ? `Estimated from ${totalOpenQueue} active Waiting/Confirmed appointments across ${totalDoctors} active doctors.`
            : "Insufficient open queue or active doctor data to estimate waiting times.",
      },
      summary: {
        totalOpenQueue,
        waitingRequests: openAppointments.filter((a) => a.status === "Waiting").length,
        confirmedQueue: openAppointments.filter((a) => a.status === "Confirmed").length,
        completedHistorical: completedCount,
        activeDoctors: totalDoctors,
        estimatedOverallWaitMinutes: { min: overallMin, max: overallMax },
      },
      basis: `Assumes nominal ${NOMINAL_CONSULT_MINUTES}-minute consultation throughput distributed evenly across active departmental doctors in CareSync.`,
      limitations: [
        "Does not reflect real-time patient check-in timestamps or live walk-in triage delays.",
        "Queue estimate aggregates upcoming Waiting and Confirmed slots rather than trained ML delay prediction.",
      ],
      byDepartment,
    });
  } catch (error) {
    return handleAiError(res, error, "Unable to estimate waiting times.");
  }
};
