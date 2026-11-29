const mongoose = require("mongoose");
const Hospital = require("../models/Hospital");
const HospitalBedAvailability = require("../models/HospitalBedAvailability");
const { BED_CATEGORIES } = require("../models/HospitalBedAvailability");
const Patient = require("../models/Patient");
const Doctor = require("../models/Doctor");
const Staff = require("../models/Staff");
const Referral = require("../models/Referral");
const { REFERRAL_STATUSES } = require("../models/Referral");
const logActivity = require("../utils/logActivity");

const ALLOWED_TRANSITIONS = {
  Pending: ["Accepted", "Rejected", "Cancelled"],
  Accepted: ["Transfer In Progress", "Completed", "Cancelled", "Rejected"],
  "Transfer In Progress": ["Completed", "Cancelled"],
  Rejected: [],
  Completed: [],
  Cancelled: [],
};

const ACTIVE_REFERRAL_STATUSES = [
  "Pending",
  "Accepted",
  "Transfer In Progress",
];

const getActorProfile = async (req) => {
  const user = req.session?.user;
  if (!user) return { userId: "system", name: "System", role: "admin" };

  if (user.role === "admin") {
    return {
      userId: user.id || "configured-admin",
      name: user.email || "Administrator",
      role: "admin",
    };
  }
  if (user.role === "doctor") {
    const doc = await Doctor.findById(user.id).select("name");
    return {
      userId: user.id,
      name: doc?.name || "Doctor",
      role: "doctor",
    };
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

const formatReferralResponse = (referral, role) => {
  const obj = referral.toObject ? referral.toObject() : referral;
  const patient = obj.patientId;
  const source = obj.sourceHospitalId;
  const destination = obj.destinationHospitalId;

  const base = {
    _id: obj._id,
    referralCode: obj.referralCode,
    requiredBedCategory: obj.requiredBedCategory,
    clinicalPriority: obj.clinicalPriority,
    status: obj.status,
    bedReserved: obj.bedReserved,
    availabilityCheckedAt: obj.availabilityCheckedAt,
    availabilityNote: obj.availabilityNote,
    decisionNotes: obj.decisionNotes,
    partnerContactName: obj.partnerContactName,
    requestedAt: obj.requestedAt || obj.createdAt,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
    sourceHospital: source
      ? {
          _id: source._id,
          name: source.name,
          hospitalCode: source.hospitalCode,
          location: source.location,
        }
      : null,
    destinationHospital: destination
      ? {
          _id: destination._id,
          name: destination.name,
          hospitalCode: destination.hospitalCode,
          address: destination.address,
          location: destination.location,
          contactNumber: destination.contactNumber,
          contactEmail: destination.contactEmail,
          isInternal: destination.isInternal,
        }
      : null,
    referredBy: obj.referredBy,
    history: obj.history || [],
  };

  if (role === "patient") {
    base.patient = patient
      ? { _id: patient._id, fullName: patient.fullName }
      : null;
    base.referralReason = obj.referralReason;
    return base;
  }

  // Authorized clinical/admin roles receive patient identity + clinical reason,
  // without exposing patient passwords or unrelated medicalHistory blobs.
  base.patient = patient
    ? {
        _id: patient._id,
        fullName: patient.fullName,
        phone: patient.phone || "",
        age: patient.age,
        gender: patient.gender || "",
      }
    : null;
  base.referralReason = obj.referralReason;
  return base;
};

// GET /api/referrals/patients (doctor, staff, admin)
exports.listPatientsForReferral = async (_req, res) => {
  try {
    const patients = await Patient.find()
      .select("fullName age gender phone bloodGroup")
      .sort({ fullName: 1 });
    res.json(patients);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET /api/referrals (patient sees own only; doctor/staff/admin see role-scoped)
exports.listReferrals = async (req, res) => {
  try {
    const role = req.session.user.role;
    const userId = req.session.user.id;
    const { status, category, direction } = req.query;

    const query = {};
    if (role === "patient") {
      query.patientId = userId;
    } else if (role === "doctor" && req.query.scope === "mine") {
      query["referredBy.userId"] = userId;
    }

    if (status && status !== "All" && REFERRAL_STATUSES.includes(status)) {
      query.status = status;
    }
    if (category && category !== "All" && BED_CATEGORIES.includes(category)) {
      query.requiredBedCategory = category;
    }

    const referrals = await Referral.find(query)
      .populate("patientId", "fullName phone age gender")
      .populate("sourceHospitalId", "name hospitalCode location isInternal")
      .populate(
        "destinationHospitalId",
        "name hospitalCode address location contactNumber contactEmail isInternal"
      )
      .sort({ createdAt: -1 });

    const filtered = referrals.filter((item) => {
      if (!direction || direction === "All") return true;
      if (direction === "incoming") {
        return Boolean(item.destinationHospitalId?.isInternal);
      }
      if (direction === "outgoing") {
        return !item.destinationHospitalId?.isInternal;
      }
      return true;
    });

    const summary = {
      total: filtered.length,
      pending: filtered.filter((r) => r.status === "Pending").length,
      accepted: filtered.filter((r) => r.status === "Accepted").length,
      rejected: filtered.filter((r) => r.status === "Rejected").length,
      transferInProgress: filtered.filter(
        (r) => r.status === "Transfer In Progress"
      ).length,
      completed: filtered.filter((r) => r.status === "Completed").length,
      cancelled: filtered.filter((r) => r.status === "Cancelled").length,
    };

    res.json({
      summary,
      referrals: filtered.map((item) => formatReferralResponse(item, role)),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// POST /api/referrals (doctor, staff, admin ONLY — patients forbidden)
exports.createReferral = async (req, res) => {
  try {
    const {
      patientId,
      destinationHospitalId,
      sourceHospitalId,
      requiredBedCategory,
      referralReason,
      clinicalPriority = "Urgent",
    } = req.body || {};

    if (
      !mongoose.isValidObjectId(patientId) ||
      !mongoose.isValidObjectId(destinationHospitalId) ||
      !BED_CATEGORIES.includes(requiredBedCategory) ||
      !referralReason?.trim()
    ) {
      return res.status(400).json({
        message:
          "Valid patient, destination hospital, bed category, and clinical referral reason are required.",
      });
    }

    const [patient, destinationHospital, sourceHospital] = await Promise.all([
      Patient.findById(patientId).select("fullName"),
      Hospital.findById(destinationHospitalId),
      sourceHospitalId && mongoose.isValidObjectId(sourceHospitalId)
        ? Hospital.findById(sourceHospitalId)
        : Hospital.findOne({ isInternal: true }),
    ]);

    if (!patient) {
      return res.status(404).json({ message: "Patient not found." });
    }
    if (!sourceHospital) {
      return res.status(404).json({ message: "Source hospital not found." });
    }
    if (!destinationHospital || !destinationHospital.isActive) {
      return res.status(404).json({
        message: "Destination hospital not found or is inactive.",
      });
    }
    if (destinationHospital._id.equals(sourceHospital._id)) {
      return res.status(400).json({
        message: "Source and destination hospitals must be different.",
      });
    }

    // Prevent duplicate active referral requests for the same patient
    const existingActive = await Referral.findOne({
      patientId,
      status: { $in: ACTIVE_REFERRAL_STATUSES },
    });

    if (existingActive) {
      return res.status(409).json({
        message: `An active referral (${existingActive.referralCode} · ${existingActive.status}) already exists for this patient.`,
      });
    }

    // Check reported availability at request time (without prematurely confirming/reserving)
    const availability = await HospitalBedAvailability.findOne({
      hospitalId: destinationHospitalId,
      category: requiredBedCategory,
    });

    if (!availability || availability.availableBeds < 1) {
      return res.status(409).json({
        message:
          "Selected hospital has no reported available beds in this category.",
      });
    }

    const actor = await getActorProfile(req);
    const referralCode = `REF-${Date.now().toString(36).toUpperCase()}-${Math.floor(
      100 + Math.random() * 900
    )}`;

    const referral = await Referral.create({
      referralCode,
      patientId,
      sourceHospitalId: sourceHospital._id,
      destinationHospitalId: destinationHospital._id,
      requiredBedCategory,
      referralReason: referralReason.trim(),
      clinicalPriority: ["Routine", "Urgent", "Critical"].includes(
        clinicalPriority
      )
        ? clinicalPriority
        : "Urgent",
      referredBy: actor,
      status: "Pending",
      bedReserved: false,
      availabilityCheckedAt: new Date(),
      availabilityNote: `Reported ${availability.availableBeds} available beds (${availability.dataSource}) at referral initiation. Awaiting destination hospital confirmation.`,
      history: [
        {
          status: "Pending",
          changedBy: actor.name,
          changedByRole: actor.role,
          note: "Referral initiated; pending destination hospital confirmation.",
          timestamp: new Date(),
        },
      ],
    });

    await logActivity({
      action: "CREATE",
      module: "Hospital Referrals",
      description: `Initiated referral ${referral.referralCode} to ${destinationHospital.name} (${requiredBedCategory})`,
      recordId: referral._id.toString(),
      performedBy: actor.name,
    });

    const populated = await Referral.findById(referral._id)
      .populate("patientId", "fullName phone age gender")
      .populate("sourceHospitalId", "name hospitalCode location isInternal")
      .populate(
        "destinationHospitalId",
        "name hospitalCode address location contactNumber contactEmail isInternal"
      );

    res.status(201).json({
      message:
        "Referral request submitted. Bed admission is NOT confirmed until accepted by the destination hospital.",
      referral: formatReferralResponse(populated, req.session.user.role),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "An active referral already exists for this patient.",
      });
    }
    res.status(500).json({ message: error.message });
  }
};

// PATCH /api/referrals/:id/status (partner acceptance/rejection & coordination with transaction)
exports.updateReferralStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, decisionNotes = "", partnerContactName = "" } =
      req.body || {};

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid referral ID." });
    }
    if (!REFERRAL_STATUSES.includes(status)) {
      return res.status(400).json({ message: "Invalid referral status." });
    }

    const role = req.session.user.role;

    // Doctors may only cancel referrals they initiated (or pending referrals),
    // while Admin and authorized Staff coordinate partner acceptance/transfer/completion.
    if (role === "doctor" && status !== "Cancelled") {
      return res.status(403).json({
        message:
          "Only authorized hospital coordinators or partner staff can accept, reject, or complete referrals.",
      });
    }

    const actor = await getActorProfile(req);

    let updatedReferral;
    let conflictError = null;
    let notFoundError = null;
    let forbiddenError = null;

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const referral = await Referral.findById(id).session(session);
        if (!referral) {
          notFoundError = "Referral request not found.";
          return;
        }

        if (
          role === "doctor" &&
          referral.referredBy?.userId !== req.session.user.id
        ) {
          forbiddenError = "You can only cancel referrals you initiated.";
          return;
        }

        const allowedNext = ALLOWED_TRANSITIONS[referral.status] || [];
        if (!allowedNext.includes(status)) {
          conflictError = `Cannot transition referral from ${referral.status} to ${status}.`;
          return;
        }

        // Critical concurrency-protected check when accepting a referral:
        // Re-check destination bed availability inside transaction and atomically reserve 1 bed.
        if (status === "Accepted") {
          const destHospital = await Hospital.findById(
            referral.destinationHospitalId
          ).session(session);

          if (!destHospital || !destHospital.isActive) {
            conflictError =
              "Destination hospital is no longer active in the network.";
            return;
          }

          if (!destHospital.isInternal) {
            const updatedAvailability =
              await HospitalBedAvailability.findOneAndUpdate(
                {
                  hospitalId: referral.destinationHospitalId,
                  category: referral.requiredBedCategory,
                  availableBeds: { $gte: 1 },
                  $expr: { $lt: ["$occupiedBeds", "$totalBeds"] },
                },
                {
                  $inc: { occupiedBeds: 1, availableBeds: -1 },
                  $set: {
                    lastUpdatedAt: new Date(),
                    verificationStatus: "Verified",
                  },
                },
                { new: true, session }
              );

            if (!updatedAvailability) {
              conflictError =
                "Availability re-check failed: no available beds remaining in this category at the destination hospital.";
              return;
            }

            referral.bedReserved = true;
            referral.availabilityCheckedAt = new Date();
            referral.availabilityNote = `Availability re-checked and 1 ${referral.requiredBedCategory} bed reserved (${updatedAvailability.availableBeds} remaining).`;
          }
        }

        // Release reserved bed if an Accepted or Transfer In Progress referral is Cancelled or Rejected
        if (
          ["Cancelled", "Rejected"].includes(status) &&
          referral.bedReserved === true
        ) {
          await HospitalBedAvailability.findOneAndUpdate(
            {
              hospitalId: referral.destinationHospitalId,
              category: referral.requiredBedCategory,
              occupiedBeds: { $gte: 1 },
            },
            {
              $inc: { occupiedBeds: -1, availableBeds: 1 },
              $set: { lastUpdatedAt: new Date() },
            },
            { session }
          );
          referral.bedReserved = false;
          referral.availabilityNote =
            "Reserved bed released due to referral cancellation/rejection.";
        }

        referral.status = status;
        if (decisionNotes?.trim()) {
          referral.decisionNotes = decisionNotes.trim();
        }
        if (partnerContactName?.trim()) {
          referral.partnerContactName = partnerContactName.trim();
        }

        referral.history.push({
          status,
          changedBy: actor.name,
          changedByRole: actor.role,
          note: decisionNotes?.trim() || `Referral status updated to ${status}.`,
          timestamp: new Date(),
        });

        updatedReferral = await referral.save({ session });
      });
    } finally {
      await session.endSession();
    }

    if (notFoundError) {
      return res.status(404).json({ message: notFoundError });
    }
    if (forbiddenError) {
      return res.status(403).json({ message: forbiddenError });
    }
    if (conflictError) {
      return res.status(409).json({ message: conflictError });
    }

    await logActivity({
      action: "UPDATE",
      module: "Hospital Referrals",
      description: `Referral ${updatedReferral.referralCode} updated to ${status}`,
      recordId: updatedReferral._id.toString(),
      performedBy: actor.name,
    });

    const populated = await Referral.findById(updatedReferral._id)
      .populate("patientId", "fullName phone age gender")
      .populate("sourceHospitalId", "name hospitalCode location isInternal")
      .populate(
        "destinationHospitalId",
        "name hospitalCode address location contactNumber contactEmail isInternal"
      );

    res.json({
      message: `Referral updated to ${status}.`,
      referral: formatReferralResponse(populated, role),
    });
  } catch (error) {
    if (
      error.code === 112 ||
      error.hasErrorLabel?.("TransientTransactionError")
    ) {
      return res.status(409).json({
        message:
          "Concurrent referral status conflict detected. No reservation changed; please retry.",
      });
    }
    res.status(500).json({ message: error.message });
  }
};
