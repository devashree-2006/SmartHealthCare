const mongoose = require("mongoose");
const Admission = require("../models/Admission");
const Bed = require("../models/Bed");
const Patient = require("../models/Patient");
const Doctor = require("../models/Doctor");
const Staff = require("../models/Staff");
const logActivity = require("../utils/logActivity");

const getActorProfile = async (req) => {
  const user = req.session?.user;
  if (!user) return { userId: "system", name: "System", role: "admin" };
  if (user.role === "admin") {
    return {
      userId: user.id || "configured-admin",
      name: user.name || user.email || "Administrator",
      role: "admin",
    };
  }
  if (user.role === "doctor") {
    const doc = await Doctor.findById(user.id).select("name");
    return { userId: user.id, name: doc?.name || "Doctor", role: "doctor" };
  }
  if (user.role === "staff") {
    const staff = await Staff.findById(user.id).select("name staffId");
    return {
      userId: user.id,
      name: staff?.name || staff?.staffId || "Hospital Staff",
      role: "staff",
    };
  }
  return { userId: user.id, name: "Patient", role: "patient" };
};

const generateAdmissionCode = () =>
  `ADM-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;

// List admissions (role-scoped)
const listAdmissions = async (req, res) => {
  try {
    const { role, id } = req.session.user;
    const filter = {};

    if (role === "patient") {
      filter.patientId = id;
    } else if (role === "doctor") {
      if (req.query.scope === "mine") {
        filter.attendingDoctorId = id;
      }
    }

    if (req.query.status && req.query.status !== "All") {
      filter.status = req.query.status;
    }

    const admissions = await Admission.find(filter)
      .populate("patientId", "patientCode fullName phone age gender bloodGroup")
      .populate("attendingDoctorId", "doctorCode name specialization")
      .populate("departmentId", "name code floor")
      .populate("wardId", "name wardCode wardType floor")
      .populate("bedId", "bedNumber ward type status")
      .sort({ admittedAt: -1, createdAt: -1 });

    res.json(admissions);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Create admission + atomic bed allocation
const createAdmission = async (req, res) => {
  const {
    patientId,
    attendingDoctorId,
    bedId,
    departmentId,
    admissionReason,
    diagnosis,
    priority,
  } = req.body || {};

  if (
    !mongoose.isValidObjectId(patientId) ||
    !mongoose.isValidObjectId(attendingDoctorId) ||
    !mongoose.isValidObjectId(bedId) ||
    !admissionReason?.trim()
  ) {
    return res.status(400).json({
      message:
        "Valid patientId, attendingDoctorId, bedId and admissionReason are required.",
    });
  }

  if (departmentId && !mongoose.isValidObjectId(departmentId)) {
    return res.status(400).json({ message: "Invalid departmentId." });
  }

  const [patient, doctor] = await Promise.all([
    Patient.findById(patientId).select("fullName"),
    Doctor.findById(attendingDoctorId).select("name departmentId"),
  ]);

  if (!patient) return res.status(404).json({ message: "Patient not found." });
  if (!doctor) return res.status(404).json({ message: "Doctor not found." });

  const actor = await getActorProfile(req);
  const session = await mongoose.startSession();
  let createdAdmission = null;

  try {
    await session.withTransaction(async () => {
      const existingActive = await Admission.exists({
        patientId,
        status: "Admitted",
      }).session(session);

      if (existingActive) {
        const err = new Error("Patient already has an active admission.");
        err.statusCode = 409;
        throw err;
      }

      // Atomic conditional update prevents concurrent double-allocation of the same bed
      const claimedBed = await Bed.findOneAndUpdate(
        { _id: bedId, status: "Available", currentAdmissionId: null },
        {
          $set: {
            status: "Occupied",
            currentPatientId: patientId,
          },
        },
        { new: true, session }
      );

      if (!claimedBed) {
        const err = new Error(
          "Selected bed is no longer available for allocation."
        );
        err.statusCode = 409;
        throw err;
      }

      const [admission] = await Admission.create(
        [
          {
            admissionCode: generateAdmissionCode(),
            patientId,
            attendingDoctorId,
            departmentId:
              departmentId ||
              claimedBed.departmentId ||
              doctor.departmentId ||
              null,
            wardId: claimedBed.wardId || null,
            bedId: claimedBed._id,
            bedNumber: claimedBed.bedNumber,
            admittedBy: actor,
            admissionReason: admissionReason.trim(),
            diagnosis: diagnosis?.trim() || "",
            priority: priority || "Urgent",
            status: "Admitted",
            admittedAt: new Date(),
            history: [
              {
                status: "Admitted",
                bedId: claimedBed._id,
                bedNumber: claimedBed.bedNumber,
                changedBy: actor.name,
                changedByRole: actor.role,
                note: `Admitted and allocated bed ${claimedBed.bedNumber}`,
                timestamp: new Date(),
              },
            ],
          },
        ],
        { session }
      );

      await Bed.findByIdAndUpdate(
        claimedBed._id,
        { $set: { currentAdmissionId: admission._id } },
        { session }
      );

      createdAdmission = admission;
    });

    await logActivity({
      action: "CREATE",
      module: "Bed Allocation",
      description: `Admitted ${patient.fullName} to bed ${createdAdmission.bedNumber} (${createdAdmission.admissionCode})`,
      recordId: createdAdmission._id.toString(),
      performedBy: actor.name,
    });

    const populated = await Admission.findById(createdAdmission._id)
      .populate("patientId", "patientCode fullName phone age gender bloodGroup")
      .populate("attendingDoctorId", "doctorCode name specialization")
      .populate("departmentId", "name code")
      .populate("wardId", "name wardCode wardType")
      .populate("bedId", "bedNumber ward type status");

    res.status(201).json({
      message: "Patient admitted and bed allocated atomically.",
      admission: populated,
    });
  } catch (error) {
    const status =
      error.statusCode || (error.code === 11000 ? 409 : 400);
    res.status(status).json({
      message:
        error.code === 11000
          ? "Concurrent admission or bed allocation conflict detected."
          : error.message,
    });
  } finally {
    session.endSession();
  }
};

// Transfer admitted patient atomically to another available bed
const transferAdmissionBed = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid admission ID." });
  }
  const { newBedId, note } = req.body || {};
  if (!mongoose.isValidObjectId(newBedId)) {
    return res.status(400).json({ message: "Valid newBedId is required." });
  }

  const actor = await getActorProfile(req);
  const session = await mongoose.startSession();
  let updatedAdmission = null;

  try {
    await session.withTransaction(async () => {
      const admission = await Admission.findById(req.params.id).session(session);
      if (!admission) {
        const err = new Error("Admission not found.");
        err.statusCode = 404;
        throw err;
      }
      if (admission.status !== "Admitted") {
        const err = new Error("Only active admissions can transfer beds.");
        err.statusCode = 400;
        throw err;
      }
      if (admission.bedId.toString() === newBedId) {
        const err = new Error("Destination bed must be different from current bed.");
        err.statusCode = 400;
        throw err;
      }

      const newBed = await Bed.findOneAndUpdate(
        { _id: newBedId, status: "Available", currentAdmissionId: null },
        {
          $set: {
            status: "Occupied",
            currentPatientId: admission.patientId,
            currentAdmissionId: admission._id,
          },
        },
        { new: true, session }
      );
      if (!newBed) {
        const err = new Error("Destination bed is not available.");
        err.statusCode = 409;
        throw err;
      }

      await Bed.findOneAndUpdate(
        { _id: admission.bedId, currentAdmissionId: admission._id },
        {
          $set: {
            status: "Available",
            currentPatientId: null,
            currentAdmissionId: null,
          },
        },
        { session }
      );

      const previousBedNumber = admission.bedNumber;
      admission.bedId = newBed._id;
      admission.bedNumber = newBed.bedNumber;
      if (newBed.wardId) admission.wardId = newBed.wardId;
      if (newBed.departmentId) admission.departmentId = newBed.departmentId;
      admission.history.push({
        status: "Admitted",
        bedId: newBed._id,
        bedNumber: newBed.bedNumber,
        changedBy: actor.name,
        changedByRole: actor.role,
        note:
          note?.trim() ||
          `Transferred from bed ${previousBedNumber} to ${newBed.bedNumber}`,
        timestamp: new Date(),
      });

      await admission.save({ session });
      updatedAdmission = admission;
    });

    await logActivity({
      action: "UPDATE",
      module: "Bed Allocation",
      description: `Transferred admission ${updatedAdmission.admissionCode} to bed ${updatedAdmission.bedNumber}`,
      recordId: updatedAdmission._id.toString(),
      performedBy: actor.name,
    });

    res.json({
      message: "Bed transfer completed atomically.",
      admission: updatedAdmission,
    });
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  } finally {
    session.endSession();
  }
};

// Discharge admission and atomically release bed
const dischargeAdmission = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid admission ID." });
  }

  const { dischargeSummary, note } = req.body || {};
  const actor = await getActorProfile(req);
  const session = await mongoose.startSession();
  let dischargedAdmission = null;

  try {
    await session.withTransaction(async () => {
      const admission = await Admission.findById(req.params.id).session(session);
      if (!admission) {
        const err = new Error("Admission not found.");
        err.statusCode = 404;
        throw err;
      }
      if (admission.status !== "Admitted") {
        const err = new Error(
          `Cannot discharge admission in "${admission.status}" status.`
        );
        err.statusCode = 400;
        throw err;
      }

      admission.status = "Discharged";
      admission.dischargedAt = new Date();
      if (dischargeSummary !== undefined) {
        admission.dischargeSummary = String(dischargeSummary).trim();
      }
      admission.history.push({
        status: "Discharged",
        bedId: admission.bedId,
        bedNumber: admission.bedNumber,
        changedBy: actor.name,
        changedByRole: actor.role,
        note: note?.trim() || `Discharged and released bed ${admission.bedNumber}`,
        timestamp: new Date(),
      });

      await admission.save({ session });

      await Bed.findOneAndUpdate(
        { _id: admission.bedId, currentAdmissionId: admission._id },
        {
          $set: {
            status: "Available",
            currentPatientId: null,
            currentAdmissionId: null,
          },
        },
        { session }
      );

      dischargedAdmission = admission;
    });

    await logActivity({
      action: "UPDATE",
      module: "Admissions",
      description: `Discharged ${dischargedAdmission.admissionCode} and released bed ${dischargedAdmission.bedNumber}`,
      recordId: dischargedAdmission._id.toString(),
      performedBy: actor.name,
    });

    res.json({
      message: "Patient discharged and bed released.",
      admission: dischargedAdmission,
    });
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  } finally {
    session.endSession();
  }
};

module.exports = {
  listAdmissions,
  createAdmission,
  transferAdmissionBed,
  dischargeAdmission,
};
