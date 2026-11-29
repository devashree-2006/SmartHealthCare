const mongoose = require("mongoose");
const MedicalRecord = require("../models/MedicalRecord");
const Prescription = require("../models/Prescription");
const Patient = require("../models/Patient");
const Doctor = require("../models/Doctor");
const logActivity = require("../utils/logActivity");

const makeCode = (prefix) =>
  `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;

// --- MEDICAL RECORDS ---

const listMyMedicalRecords = async (req, res) => {
  try {
    const records = await MedicalRecord.find({
      patientId: req.session.user.id,
      patientVisible: true,
    })
      .populate("doctorId", "name specialization")
      .populate("departmentId", "name code")
      .sort({ recordedAt: -1, createdAt: -1 });
    res.json(records);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const listMedicalRecords = async (req, res) => {
  try {
    const { role, id } = req.session.user;
    const filter = {};

    if (role === "patient") {
      filter.patientId = id;
      filter.patientVisible = true;
    } else {
      if (req.query.patientId && mongoose.isValidObjectId(req.query.patientId)) {
        filter.patientId = req.query.patientId;
      }
      if (role === "doctor" && req.query.scope === "mine") {
        filter.doctorId = id;
      }
    }

    if (req.query.recordType && req.query.recordType !== "All") {
      filter.recordType = req.query.recordType;
    }

    const records = await MedicalRecord.find(filter)
      .populate("patientId", "patientCode fullName age gender bloodGroup")
      .populate("doctorId", "name specialization")
      .populate("departmentId", "name code")
      .sort({ recordedAt: -1, createdAt: -1 });

    res.json(records);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const createMedicalRecord = async (req, res) => {
  try {
    const { role, id } = req.session.user;
    const {
      patientId,
      doctorId: bodyDoctorId,
      departmentId,
      departmentName,
      appointmentId,
      admissionId,
      recordType,
      title,
      summary,
      details,
      diagnosis,
      vitals,
      patientVisible,
    } = req.body || {};

    const targetDoctorId = role === "doctor" ? id : bodyDoctorId;
    if (
      !mongoose.isValidObjectId(patientId) ||
      !mongoose.isValidObjectId(targetDoctorId) ||
      !recordType ||
      !title?.trim() ||
      !summary?.trim()
    ) {
      return res.status(400).json({
        message: "Valid patientId, doctorId, recordType, title and summary are required.",
      });
    }

    const [patient, doctor] = await Promise.all([
      Patient.findById(patientId).select("fullName"),
      Doctor.findById(targetDoctorId).select("name specialization departmentId"),
    ]);
    if (!patient) return res.status(404).json({ message: "Patient not found." });
    if (!doctor) return res.status(404).json({ message: "Doctor not found." });

    const record = await MedicalRecord.create({
      recordCode: makeCode("MR"),
      patientId,
      doctorId: targetDoctorId,
      departmentId:
        departmentId && mongoose.isValidObjectId(departmentId)
          ? departmentId
          : doctor.departmentId || null,
      departmentName: departmentName?.trim() || doctor.specialization || "",
      appointmentId:
        appointmentId && mongoose.isValidObjectId(appointmentId)
          ? appointmentId
          : null,
      admissionId:
        admissionId && mongoose.isValidObjectId(admissionId) ? admissionId : null,
      recordType,
      title: title.trim(),
      summary: summary.trim(),
      details: details?.trim() || "",
      diagnosis: diagnosis?.trim() || "",
      vitals:
        vitals && typeof vitals === "object"
          ? {
              bloodPressure: String(vitals.bloodPressure || ""),
              heartRate: String(vitals.heartRate || ""),
              temperature: String(vitals.temperature || ""),
              oxygenSaturation: String(vitals.oxygenSaturation || ""),
            }
          : undefined,
      patientVisible:
        patientVisible !== undefined ? Boolean(patientVisible) : true,
    });

    await logActivity({
      action: "CREATE",
      module: "Medical Records",
      description: `Created ${record.recordType} record (${record.recordCode}) for ${patient.fullName}`,
      recordId: record._id.toString(),
      performedBy: doctor.name,
    });

    res.status(201).json(record);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// --- PRESCRIPTIONS ---

const listMyPrescriptions = async (req, res) => {
  try {
    const prescriptions = await Prescription.find({
      patientId: req.session.user.id,
      patientVisible: true,
    })
      .populate("doctorId", "name specialization")
      .sort({ prescribedAt: -1, createdAt: -1 });
    res.json(prescriptions);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const listPrescriptions = async (req, res) => {
  try {
    const { role, id } = req.session.user;
    const filter = {};

    if (role === "patient") {
      filter.patientId = id;
      filter.patientVisible = true;
    } else {
      if (req.query.patientId && mongoose.isValidObjectId(req.query.patientId)) {
        filter.patientId = req.query.patientId;
      }
      if (role === "doctor" && req.query.scope === "mine") {
        filter.doctorId = id;
      }
    }

    if (req.query.status && req.query.status !== "All") {
      filter.status = req.query.status;
    }

    const prescriptions = await Prescription.find(filter)
      .populate("patientId", "patientCode fullName age gender")
      .populate("doctorId", "name specialization")
      .sort({ prescribedAt: -1, createdAt: -1 });

    res.json(prescriptions);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const createPrescription = async (req, res) => {
  try {
    const { role, id } = req.session.user;
    const {
      patientId,
      doctorId: bodyDoctorId,
      appointmentId,
      admissionId,
      diagnosis,
      medications,
      notes,
      patientVisible,
    } = req.body || {};

    const targetDoctorId = role === "doctor" ? id : bodyDoctorId;
    if (
      !mongoose.isValidObjectId(patientId) ||
      !mongoose.isValidObjectId(targetDoctorId) ||
      !diagnosis?.trim() ||
      !Array.isArray(medications) ||
      medications.length === 0
    ) {
      return res.status(400).json({
        message:
          "Valid patientId, doctorId, diagnosis and at least one medication are required.",
      });
    }

    const [patient, doctor] = await Promise.all([
      Patient.findById(patientId).select("fullName"),
      Doctor.findById(targetDoctorId).select("name"),
    ]);
    if (!patient) return res.status(404).json({ message: "Patient not found." });
    if (!doctor) return res.status(404).json({ message: "Doctor not found." });

    const prescription = await Prescription.create({
      prescriptionCode: makeCode("RX"),
      patientId,
      doctorId: targetDoctorId,
      appointmentId:
        appointmentId && mongoose.isValidObjectId(appointmentId)
          ? appointmentId
          : null,
      admissionId:
        admissionId && mongoose.isValidObjectId(admissionId) ? admissionId : null,
      diagnosis: diagnosis.trim(),
      medications: medications.map((m) => ({
        name: String(m.name || "").trim(),
        dosage: String(m.dosage || "").trim(),
        frequency: String(m.frequency || "").trim(),
        duration: String(m.duration || "").trim(),
        instructions: String(m.instructions || "").trim(),
      })),
      notes: notes?.trim() || "",
      patientVisible:
        patientVisible !== undefined ? Boolean(patientVisible) : true,
    });

    await logActivity({
      action: "CREATE",
      module: "Prescriptions",
      description: `Issued prescription ${prescription.prescriptionCode} for ${patient.fullName}`,
      recordId: prescription._id.toString(),
      performedBy: doctor.name,
    });

    res.status(201).json(prescription);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const updatePrescriptionStatus = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid prescription ID." });
    }
    const { status } = req.body || {};
    if (!["Active", "Completed", "Discontinued"].includes(status)) {
      return res.status(400).json({ message: "Invalid prescription status." });
    }

    const { role, id } = req.session.user;
    const filter =
      role === "doctor"
        ? { _id: req.params.id, doctorId: id }
        : { _id: req.params.id };

    const prescription = await Prescription.findOneAndUpdate(
      filter,
      { status },
      { new: true, runValidators: true }
    );
    if (!prescription) {
      return res.status(404).json({ message: "Prescription not found." });
    }
    res.json(prescription);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

module.exports = {
  listMyMedicalRecords,
  listMedicalRecords,
  createMedicalRecord,
  listMyPrescriptions,
  listPrescriptions,
  createPrescription,
  updatePrescriptionStatus,
};
