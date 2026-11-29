const mongoose = require("mongoose");
const Bed = require("../models/Bed");
const Ward = require("../models/Ward");
const Department = require("../models/Department");
const logActivity = require("../utils/logActivity");

const getActorLabel = (req) => {
  const user = req.session?.user;
  if (!user) return "System";
  return (
    user.name ||
    user.email ||
    (user.role === "staff" ? "Hospital Staff" : "Administrator")
  );
};

// @desc Get all beds
const getBeds = async (req, res) => {
  try {
    const query = {};
    if (req.query.status && req.query.status !== "All") {
      query.status = req.query.status;
    }
    if (req.query.type && req.query.type !== "All") {
      query.type = req.query.type;
    }
    if (req.query.wardId && mongoose.isValidObjectId(req.query.wardId)) {
      query.wardId = req.query.wardId;
    }

    const beds = await Bed.find(query)
      .populate("wardId", "name code floor")
      .populate("departmentId", "name code")
      .populate("currentPatientId", "fullName patientCode")
      .sort({ bedNumber: 1, createdAt: -1 });
    res.status(200).json(beds);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc Add a new bed
const addBed = async (req, res) => {
  try {
    const { bedNumber, ward, wardId, departmentId, type, status, notes } =
      req.body || {};

    if (!bedNumber?.trim() || (!ward?.trim() && !wardId) || !type) {
      return res.status(400).json({
        message: "Bed number, ward and type are required",
      });
    }

    const trimmedBedNumber = bedNumber.trim();
    const existingBed = await Bed.findOne({ bedNumber: trimmedBedNumber });
    if (existingBed) {
      return res.status(409).json({
        message: "Bed number already exists",
      });
    }

    let resolvedWardName = ward?.trim() || "";
    let resolvedDepartmentId = departmentId || null;

    if (wardId) {
      if (!mongoose.isValidObjectId(wardId)) {
        return res.status(400).json({ message: "Invalid wardId." });
      }
      const wardDoc = await Ward.findById(wardId);
      if (!wardDoc) {
        return res.status(404).json({ message: "Ward not found." });
      }
      if (!resolvedWardName) resolvedWardName = wardDoc.name;
      if (!resolvedDepartmentId && wardDoc.departmentId) {
        resolvedDepartmentId = wardDoc.departmentId;
      }
    }

    if (resolvedDepartmentId) {
      if (!mongoose.isValidObjectId(resolvedDepartmentId)) {
        return res.status(400).json({ message: "Invalid departmentId." });
      }
      const deptExists = await Department.exists({ _id: resolvedDepartmentId });
      if (!deptExists) {
        return res.status(404).json({ message: "Department not found." });
      }
    }

    const bed = await Bed.create({
      bedNumber: trimmedBedNumber,
      ward: resolvedWardName,
      wardId: wardId || null,
      departmentId: resolvedDepartmentId,
      type,
      status: status || "Available",
      notes: notes?.trim() || "",
    });

    await logActivity({
      action: "CREATE",
      module: "Bed Management",
      description: `Added bed ${bed.bedNumber}`,
      recordId: bed._id.toString(),
      performedBy: getActorLabel(req),
    });

    res.status(201).json(bed);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc Update a bed (allowlisted fields only)
const updateBed = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid bed ID." });
    }

    const existing = await Bed.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ message: "Bed not found" });
    }

    const role = req.session?.user?.role;
    const body = req.body || {};
    const updates = {};

    if (role === "staff") {
      // Staff may update bed status and notes
      if (body.status !== undefined) updates.status = body.status;
      if (body.notes !== undefined) updates.notes = String(body.notes).trim();
    } else {
      const allowed = ["bedNumber", "ward", "wardId", "departmentId", "type", "status", "notes"];
      for (const field of allowed) {
        if (body[field] !== undefined) {
          updates[field] =
            typeof body[field] === "string" ? body[field].trim() : body[field];
        }
      }
    }

    if (
      updates.status &&
      updates.status !== "Occupied" &&
      existing.currentAdmissionId
    ) {
      return res.status(409).json({
        message:
          "This bed is linked to an active patient admission. Discharge or transfer the admission before freeing the bed.",
      });
    }

    if (!Object.keys(updates).length) {
      return res.status(400).json({ message: "No valid bed fields provided." });
    }

    const bed = await Bed.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });

    await logActivity({
      action: "UPDATE",
      module: "Bed Management",
      description: `Updated bed ${bed.bedNumber} (${updates.status || "details"})`,
      recordId: bed._id.toString(),
      performedBy: getActorLabel(req),
    });

    res.status(200).json(bed);
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "Bed number already exists." });
    }
    res.status(400).json({ message: error.message });
  }
};

// @desc Delete a bed
const deleteBed = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid bed ID." });
    }

    const existing = await Bed.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ message: "Bed not found" });
    }

    if (existing.status === "Occupied" || existing.currentAdmissionId) {
      return res.status(409).json({
        message: "Cannot delete an occupied bed with an active admission.",
      });
    }

    await Bed.findByIdAndDelete(req.params.id);

    await logActivity({
      action: "DELETE",
      module: "Bed Management",
      description: `Deleted bed ${existing.bedNumber}`,
      recordId: existing._id.toString(),
      performedBy: getActorLabel(req),
    });

    res.status(200).json({
      message: "Bed deleted successfully",
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getBeds,
  addBed,
  updateBed,
  deleteBed,
};
