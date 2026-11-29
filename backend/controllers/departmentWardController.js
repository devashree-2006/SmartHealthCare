const mongoose = require("mongoose");
const Department = require("../models/Department");
const Ward = require("../models/Ward");
const Bed = require("../models/Bed");
const Doctor = require("../models/Doctor");
const Admission = require("../models/Admission");
const logActivity = require("../utils/logActivity");

const getActorLabel = (req) =>
  req.session?.user?.name || req.session?.user?.email || "Administrator";

// --- DEPARTMENTS ---

const listDepartments = async (req, res) => {
  try {
    const query = {};
    if (req.query.includeInactive !== "true") {
      query.isActive = true;
    }
    const departments = await Department.find(query)
      .populate("headDoctorId", "name specialization")
      .sort({ name: 1 });
    res.json(departments);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const createDepartment = async (req, res) => {
  try {
    const {
      code,
      name,
      category,
      description,
      floor,
      roomCode,
      directions,
      accessible,
      hospitalId,
      headDoctorId,
    } = req.body || {};

    if (!code?.trim() || !name?.trim()) {
      return res
        .status(400)
        .json({ message: "Department code and name are required." });
    }

    const normalizedCode = code.trim().toUpperCase();
    const trimmedName = name.trim();
    const existing = await Department.findOne({
      $or: [{ code: normalizedCode }, { name: trimmedName }],
    });
    if (existing) {
      return res
        .status(409)
        .json({ message: "Department code or name already exists." });
    }

    const department = await Department.create({
      code: normalizedCode,
      name: trimmedName,
      category: category || "Clinical",
      description: description?.trim() || "",
      floor: floor?.trim() || "Ground Floor",
      roomCode: roomCode?.trim() || "",
      directions: Array.isArray(directions)
        ? directions.map((d) => String(d).trim()).filter(Boolean)
        : [],
      accessible: accessible !== undefined ? Boolean(accessible) : true,
      hospitalId:
        hospitalId && mongoose.isValidObjectId(hospitalId) ? hospitalId : null,
      headDoctorId:
        headDoctorId && mongoose.isValidObjectId(headDoctorId)
          ? headDoctorId
          : null,
    });

    await logActivity({
      action: "CREATE",
      module: "Departments",
      description: `Created department ${department.name} (${department.code})`,
      recordId: department._id.toString(),
      performedBy: getActorLabel(req),
    });

    res.status(201).json(department);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const updateDepartment = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid department ID." });
    }

    const allowed = [
      "code",
      "name",
      "category",
      "description",
      "floor",
      "roomCode",
      "directions",
      "accessible",
      "headDoctorId",
      "isActive",
    ];
    const updates = {};
    for (const field of allowed) {
      if (req.body?.[field] !== undefined) {
        updates[field] =
          field === "code"
            ? String(req.body[field]).trim().toUpperCase()
            : typeof req.body[field] === "string"
            ? req.body[field].trim()
            : req.body[field];
      }
    }

    if (!Object.keys(updates).length) {
      return res.status(400).json({ message: "No valid department fields provided." });
    }

    const department = await Department.findByIdAndUpdate(
      req.params.id,
      updates,
      { new: true, runValidators: true }
    );
    if (!department) {
      return res.status(404).json({ message: "Department not found." });
    }

    await logActivity({
      action: "UPDATE",
      module: "Departments",
      description: `Updated department ${department.name}`,
      recordId: department._id.toString(),
      performedBy: getActorLabel(req),
    });

    res.json(department);
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "Department code or name already exists." });
    }
    res.status(400).json({ message: error.message });
  }
};

const deleteDepartment = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid department ID." });
    }
    const [hasWards, hasBeds, hasDoctors, hasActiveAdmissions] = await Promise.all([
      Ward.exists({ departmentId: req.params.id }),
      Bed.exists({ departmentId: req.params.id }),
      Doctor.exists({ departmentId: req.params.id }),
      Admission.exists({ departmentId: req.params.id, status: "Admitted" }),
    ]);
    if (hasWards || hasBeds || hasDoctors || hasActiveAdmissions) {
      return res.status(409).json({
        message:
          "Cannot delete department while wards, beds, doctors, or active admissions reference it. Deactivate it instead.",
      });
    }
    const department = await Department.findByIdAndDelete(req.params.id);
    if (!department) {
      return res.status(404).json({ message: "Department not found." });
    }

    await logActivity({
      action: "DELETE",
      module: "Departments",
      description: `Deleted department ${department.name}`,
      recordId: department._id.toString(),
      performedBy: getActorLabel(req),
    });

    res.json({ message: "Department deleted successfully." });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// --- WARDS ---

const listWards = async (req, res) => {
  try {
    const query = {};
    if (req.query.includeInactive !== "true") {
      query.isActive = true;
    }

    const [wards, beds] = await Promise.all([
      Ward.find(query).populate("departmentId", "name code").sort({ name: 1 }),
      Bed.find().select("ward wardId status type"),
    ]);

    const summary = wards.map((ward) => {
      const wardBeds = beds.filter(
        (b) =>
          (b.wardId && b.wardId.toString() === ward._id.toString()) ||
          b.ward === ward.name
      );
      const availableBeds = wardBeds.filter((b) => b.status === "Available").length;
      const occupiedBeds = wardBeds.filter((b) => b.status === "Occupied").length;
      return {
        ...ward.toObject(),
        registeredBeds: wardBeds.length,
        availableBeds,
        occupiedBeds,
      };
    });

    res.json(summary);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const createWard = async (req, res) => {
  try {
    const { wardCode, name, wardType, departmentId, hospitalId, floor, capacity } =
      req.body || {};

    if (!wardCode?.trim() || !name?.trim() || !wardType) {
      return res
        .status(400)
        .json({ message: "Ward code, name and wardType are required." });
    }

    const normalizedCode = wardCode.trim().toUpperCase();
    const trimmedName = name.trim();
    const existing = await Ward.findOne({
      $or: [{ wardCode: normalizedCode }, { name: trimmedName }],
    });
    if (existing) {
      return res.status(409).json({ message: "Ward code or name already exists." });
    }

    const ward = await Ward.create({
      wardCode: normalizedCode,
      name: trimmedName,
      wardType,
      departmentId:
        departmentId && mongoose.isValidObjectId(departmentId) ? departmentId : null,
      hospitalId:
        hospitalId && mongoose.isValidObjectId(hospitalId) ? hospitalId : null,
      floor: floor?.trim() || "First Floor",
      capacity: Number.isFinite(Number(capacity)) ? Number(capacity) : 0,
    });

    await logActivity({
      action: "CREATE",
      module: "Wards",
      description: `Created ward ${ward.name} (${ward.wardCode})`,
      recordId: ward._id.toString(),
      performedBy: getActorLabel(req),
    });

    res.status(201).json(ward);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const updateWard = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid ward ID." });
    }

    const allowed = [
      "wardCode",
      "name",
      "wardType",
      "departmentId",
      "floor",
      "capacity",
      "isActive",
    ];
    const updates = {};
    for (const field of allowed) {
      if (req.body?.[field] !== undefined) {
        updates[field] =
          field === "wardCode"
            ? String(req.body[field]).trim().toUpperCase()
            : typeof req.body[field] === "string"
            ? req.body[field].trim()
            : req.body[field];
      }
    }

    if (!Object.keys(updates).length) {
      return res.status(400).json({ message: "No valid ward fields provided." });
    }

    const ward = await Ward.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });
    if (!ward) return res.status(404).json({ message: "Ward not found." });

    await logActivity({
      action: "UPDATE",
      module: "Wards",
      description: `Updated ward ${ward.name}`,
      recordId: ward._id.toString(),
      performedBy: getActorLabel(req),
    });

    res.json(ward);
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "Ward code or name already exists." });
    }
    res.status(400).json({ message: error.message });
  }
};

const deleteWard = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid ward ID." });
    }
    const bedsInWard = await Bed.exists({ wardId: req.params.id });
    if (bedsInWard) {
      return res.status(409).json({
        message: "Cannot delete ward while beds are still assigned to it.",
      });
    }
    const ward = await Ward.findByIdAndDelete(req.params.id);
    if (!ward) return res.status(404).json({ message: "Ward not found." });

    await logActivity({
      action: "DELETE",
      module: "Wards",
      description: `Deleted ward ${ward.name}`,
      recordId: ward._id.toString(),
      performedBy: getActorLabel(req),
    });

    res.json({ message: "Ward deleted successfully." });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  listDepartments,
  createDepartment,
  updateDepartment,
  deleteDepartment,
  listWards,
  createWard,
  updateWard,
  deleteWard,
};
