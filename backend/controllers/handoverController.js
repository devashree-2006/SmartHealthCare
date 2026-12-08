const mongoose = require("mongoose");
const Handover = require("../models/Handover");
const Doctor = require("../models/Doctor");
const Notification = require("../models/Notification");

const DOCTOR_PUBLIC_FIELDS = "name doctorCode specialization departmentId";

function populateHandoverQuery(query) {
  return query
    .populate({
      path: "doctorId",
      select: DOCTOR_PUBLIC_FIELDS,
      populate: { path: "departmentId", select: "name code" },
    })
    .populate({
      path: "sharedWith.doctorId",
      select: DOCTOR_PUBLIC_FIELDS,
      populate: { path: "departmentId", select: "name code" },
    });
}

async function resolveShareRecipients(rawDoctorIds, ownerDoctorId) {
  if (rawDoctorIds === undefined || rawDoctorIds === null) {
    return { recipients: [] };
  }
  if (!Array.isArray(rawDoctorIds)) {
    return { errorStatus: 400, errorMessage: "doctorIds must be an array." };
  }

  const uniqueIds = [
    ...new Set(
      rawDoctorIds
        .map((id) => (typeof id === "string" ? id.trim() : ""))
        .filter(Boolean)
    ),
  ];

  if (uniqueIds.length === 0) {
    return { recipients: [] };
  }

  const ownerIdStr = ownerDoctorId.toString();
  if (uniqueIds.includes(ownerIdStr)) {
    return {
      errorStatus: 400,
      errorMessage: "You cannot share a handover summary with yourself.",
    };
  }

  const invalidId = uniqueIds.find((id) => !mongoose.isValidObjectId(id));
  if (invalidId) {
    return { errorStatus: 400, errorMessage: "Invalid recipient doctor ID." };
  }

  const docs = await Doctor.find({
    _id: { $in: uniqueIds },
    isActive: { $ne: false },
  })
    .select("_id name doctorCode specialization")
    .lean();

  if (docs.length !== uniqueIds.length) {
    return {
      errorStatus: 400,
      errorMessage: "One or more selected doctors do not exist or are inactive.",
    };
  }

  return { recipients: docs };
}

async function notifySharedDoctors(recipients, authorDoctorId, handover, shareNote) {
  if (!Array.isArray(recipients) || recipients.length === 0) return;

  try {
    const author = await Doctor.findById(authorDoctorId)
      .select("name doctorCode")
      .lean();
    const authorLabel = author?.name ? `Dr. ${author.name}` : "A CareSync doctor";
    const noteSuffix = shareNote ? ` Note: ${shareNote}` : "";

    await Notification.insertMany(
      recipients.map((doc) => ({
        title: "Shared Patient Handover",
        message: `${authorLabel} shared a clinical handover summary for ${handover.patientName}.${noteSuffix}`,
        type: "info",
        targetRole: "doctor",
        recipientId: doc._id,
        recipientModel: "Doctor",
        link: "/doctor/handovers",
      }))
    );
  } catch (err) {
    console.warn("Handover share notification warning:", err.message);
  }
}

exports.listHandovers = async (req, res) => {
  const doctorId = req.session.user.id;
  const records = await populateHandoverQuery(
    Handover.find({
      $or: [{ doctorId }, { "sharedWith.doctorId": doctorId }],
    }).sort({ createdAt: -1 })
  );
  res.json(records);
};

const cleanStr = (val, fallback = "", maxLen = 800) =>
  typeof val === "string" && val.trim() ? val.trim().slice(0, maxLen) : fallback;

function sanitizeSbarReport(rawSbar, recipients = [], fallbackDate = new Date()) {
  if (!rawSbar || typeof rawSbar !== "object") return null;

  const pi = rawSbar.patientInformation || {};
  const sit = rawSbar.situation || {};
  const bg = rawSbar.background || {};
  const ass = rawSbar.assessment || {};
  const rec = rawSbar.recommendation || {};
  const hd = rawSbar.handoverDetails || {};

  const receivedByDefault =
    recipients.length > 0
      ? recipients.map((d) => d.name).join(", ")
      : "Pending assignment";

  return {
    patientInformation: {
      patientName: cleanStr(pi.patientName, "Not recorded", 150),
      patientCode: cleanStr(pi.patientCode, "Not recorded", 80),
      age: cleanStr(pi.age, "Not recorded", 40),
      gender: cleanStr(pi.gender, "Not recorded", 40),
      department: cleanStr(pi.department, "Not recorded", 120),
      assignedDoctor: cleanStr(pi.assignedDoctor, "Not recorded", 150),
      admissionDateTime: cleanStr(pi.admissionDateTime, "Not recorded", 100),
      wardAndBed: cleanStr(pi.wardAndBed, "Not recorded", 150),
    },
    situation: {
      currentCondition: cleanStr(sit.currentCondition, "Not recorded", 600),
      primaryDiagnosis: cleanStr(sit.primaryDiagnosis, "Not recorded", 400),
      reasonForAdmission: cleanStr(sit.reasonForAdmission, "Not recorded", 400),
      clinicalStatus: cleanStr(sit.clinicalStatus, "Not recorded", 120),
    },
    background: {
      medicalHistory: cleanStr(bg.medicalHistory, "Not recorded", 800),
      knownAllergies: cleanStr(bg.knownAllergies, "Not recorded", 400),
      previousSurgeries: cleanStr(bg.previousSurgeries, "Not recorded", 400),
      currentMedications: cleanStr(bg.currentMedications, "Not recorded", 800),
      investigationReports: cleanStr(bg.investigationReports, "Not recorded", 700),
    },
    assessment: {
      latestVitals: cleanStr(ass.latestVitals, "Not recorded", 400),
      clinicalObservations: cleanStr(ass.clinicalObservations, "Not recorded", 800),
      testResults: cleanStr(ass.testResults, "Not recorded", 700),
      conditionChanges: cleanStr(ass.conditionChanges, "Not recorded", 600),
      pendingInvestigations: cleanStr(ass.pendingInvestigations, "Not recorded", 600),
    },
    recommendation: {
      treatmentAndMedications: cleanStr(rec.treatmentAndMedications, "Not recorded", 800),
      pendingTestsAndProcedures: cleanStr(rec.pendingTestsAndProcedures, "Not recorded", 600),
      followUpRequirements: cleanStr(rec.followUpRequirements, "Not recorded", 700),
      monitoringInstructions: cleanStr(rec.monitoringInstructions, "Not recorded", 700),
      nextShiftTasks: cleanStr(rec.nextShiftTasks, "Not recorded", 700),
    },
    handoverDetails: {
      handedOverBy: cleanStr(hd.handedOverBy, "Not recorded", 150),
      receivedBy: cleanStr(hd.receivedBy, receivedByDefault, 200),
      handoverDateTime: cleanStr(
        hd.handoverDateTime,
        `${new Date(fallbackDate).toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata",
        })} IST`,
        100
      ),
      reviewStatus: cleanStr(hd.reviewStatus, "Reviewed & Approved by Clinician", 120),
    },
  };
}

exports.createHandover = async (req, res) => {
  const {
    patientName,
    patientId,
    condition,
    treatment,
    followUp,
    notes,
    sharedWithDoctorIds,
    shareNote,
    sbarReport,
    aiGenerated,
    reviewStatus,
  } = req.body;

  if (!patientName?.trim() || !condition?.trim()) {
    return res.status(400).json({ message: "Patient name and condition are required." });
  }
  if (patientId && !mongoose.isValidObjectId(patientId)) {
    return res.status(400).json({ message: "Invalid patient ID." });
  }

  const { recipients, errorStatus, errorMessage } = await resolveShareRecipients(
    sharedWithDoctorIds,
    req.session.user.id
  );
  if (errorStatus) {
    return res.status(errorStatus).json({ message: errorMessage });
  }

  const cleanShareNote =
    typeof shareNote === "string" ? shareNote.trim().slice(0, 500) : "";
  const now = new Date();
  const normalizedSbar = sanitizeSbarReport(sbarReport, recipients, now);
  const allowedReviewStatuses = [
    "Manual Entry",
    "AI Reviewed & Saved",
    "Pending Review",
  ];
  const resolvedReviewStatus = allowedReviewStatuses.includes(reviewStatus)
    ? reviewStatus
    : aiGenerated
    ? "AI Reviewed & Saved"
    : "Manual Entry";

  const created = await Handover.create({
    doctorId: req.session.user.id,
    patientId: patientId || null,
    patientName: patientName.trim(),
    condition: condition.trim(),
    treatment: treatment || "",
    followUp: followUp || "",
    notes: notes || "",
    aiGenerated: Boolean(aiGenerated),
    reviewStatus: resolvedReviewStatus,
    sbarReport: normalizedSbar,
    sharedWith: recipients.map((doc) => ({
      doctorId: doc._id,
      sharedAt: now,
      note: cleanShareNote,
    })),
  });

  await notifySharedDoctors(recipients, req.session.user.id, created, cleanShareNote);

  const handover = await populateHandoverQuery(Handover.findById(created._id));
  res.status(201).json({ handover });
};

exports.shareHandover = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid handover ID." });
  }

  const handover = await Handover.findById(req.params.id);
  if (!handover) {
    return res.status(404).json({ message: "Handover not found." });
  }

  if (handover.doctorId.toString() !== req.session.user.id) {
    return res.status(403).json({
      message: "Only the authoring doctor can manage sharing for this handover summary.",
    });
  }

  const { doctorIds, shareNote } = req.body || {};
  if (!Array.isArray(doctorIds)) {
    return res.status(400).json({ message: "doctorIds array is required." });
  }

  const { recipients, errorStatus, errorMessage } = await resolveShareRecipients(
    doctorIds,
    req.session.user.id
  );
  if (errorStatus) {
    return res.status(errorStatus).json({ message: errorMessage });
  }

  const hasShareNote = typeof shareNote === "string";
  const cleanShareNote = hasShareNote ? shareNote.trim().slice(0, 500) : "";
  const existingMap = new Map(
    (handover.sharedWith || []).map((entry) => [entry.doctorId.toString(), entry])
  );
  const newlyAdded = [];
  const now = new Date();

  handover.sharedWith = recipients.map((doc) => {
    const key = doc._id.toString();
    const existing = existingMap.get(key);
    if (!existing) {
      newlyAdded.push(doc);
    }
    return {
      doctorId: doc._id,
      sharedAt: existing?.sharedAt || now,
      note: hasShareNote ? cleanShareNote : existing?.note || "",
    };
  });

  await handover.save();
  await notifySharedDoctors(newlyAdded, req.session.user.id, handover, cleanShareNote);

  const populated = await populateHandoverQuery(Handover.findById(handover._id));
  res.json({
    handover: populated,
    message:
      recipients.length > 0
        ? `Handover shared with ${recipients.length} ${recipients.length === 1 ? "doctor" : "doctors"}.`
        : "Handover sharing cleared.",
  });
};

exports.deleteHandover = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid handover ID." });
  }
  const handover = await Handover.findOneAndDelete({ _id: req.params.id, doctorId: req.session.user.id });
  if (!handover) return res.status(404).json({ message: "Handover not found." });
  res.json({ message: "Handover deleted." });
};
