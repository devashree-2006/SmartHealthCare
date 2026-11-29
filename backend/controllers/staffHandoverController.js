const mongoose = require("mongoose");
const StaffHandover = require("../models/StaffHandover");
const Patient = require("../models/Patient");

// Get all handovers
const getHandovers = async (req, res) => {
  try {
    const handovers = await StaffHandover.find()
      .populate("patientId", "fullName patientCode")
      .populate("staffId", "name staffId")
      .sort({ createdAt: -1 });
    res.status(200).json(handovers);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Create a handover (allowlisted)
const createHandover = async (req, res) => {
  try {
    const { patientId, patient, ward, from, to, condition, notes, status } =
      req.body || {};

    let resolvedPatient = patient?.trim() || "";
    if (patientId) {
      if (!mongoose.isValidObjectId(patientId)) {
        return res.status(400).json({ message: "Invalid patientId." });
      }
      const p = await Patient.findById(patientId).select("fullName");
      if (!p) return res.status(404).json({ message: "Patient not found." });
      if (!resolvedPatient) resolvedPatient = p.fullName;
    }

    if (!resolvedPatient || !ward?.trim() || !from?.trim() || !to?.trim() || !condition) {
      return res.status(400).json({
        message: "Patient, ward, from shift, to shift and condition are required.",
      });
    }

    const handover = await StaffHandover.create({
      patientId: patientId || null,
      staffId: req.session.user.role === "staff" ? req.session.user.id : null,
      patient: resolvedPatient,
      ward: ward.trim(),
      from: from.trim(),
      to: to.trim(),
      condition,
      notes: notes?.trim() || "",
      status,
    });
    res.status(201).json(handover);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// Update handover (allowlisted)
const updateHandover = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid handover ID." });
    }

    const body = req.body || {};
    const updates = {};
    for (const field of ["ward", "from", "to", "condition", "notes", "status"]) {
      if (body[field] !== undefined) {
        updates[field] = typeof body[field] === "string" ? body[field].trim() : body[field];
      }
    }

    if (!Object.keys(updates).length) {
      return res.status(400).json({ message: "No valid handover updates provided." });
    }

    const handover = await StaffHandover.findByIdAndUpdate(
      req.params.id,
      updates,
      { new: true, runValidators: true }
    );

    if (!handover) {
      return res.status(404).json({ message: "Handover not found" });
    }

    res.status(200).json(handover);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// Delete handover
const deleteHandover = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid handover ID." });
    }

    const handover = await StaffHandover.findByIdAndDelete(req.params.id);

    if (!handover) {
      return res.status(404).json({ message: "Handover not found" });
    }

    res.status(200).json({ message: "Handover deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getHandovers,
  createHandover,
  updateHandover,
  deleteHandover,
};
