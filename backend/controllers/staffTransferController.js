const mongoose = require("mongoose");
const StaffTransfer = require("../models/StaffTransfer");
const Patient = require("../models/Patient");

// Get all staff transfers
const getStaffTransfers = async (req, res) => {
  try {
    const transfers = await StaffTransfer.find()
      .populate("patientId", "fullName patientCode")
      .populate("staffId", "name staffId")
      .sort({ createdAt: -1 });
    res.status(200).json(transfers);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Create a staff transfer (allowlisted fields)
const addStaffTransfer = async (req, res) => {
  try {
    const { patientId, patient, from, to, reason, priority, status, time } =
      req.body || {};

    if (!from?.trim() || !to?.trim() || !reason?.trim()) {
      return res
        .status(400)
        .json({ message: "From ward, to ward, and reason are required." });
    }
    if (from.trim() === to.trim()) {
      return res.status(400).json({
        message: "Source and destination wards must be different.",
      });
    }

    let resolvedPatientName = patient?.trim() || "";
    if (patientId) {
      if (!mongoose.isValidObjectId(patientId)) {
        return res.status(400).json({ message: "Invalid patientId." });
      }
      const p = await Patient.findById(patientId).select("fullName");
      if (!p) return res.status(404).json({ message: "Patient not found." });
      if (!resolvedPatientName) resolvedPatientName = p.fullName;
    }

    if (!resolvedPatientName) {
      return res.status(400).json({ message: "Patient name or patientId is required." });
    }

    const transfer = await StaffTransfer.create({
      patientId: patientId || null,
      staffId: req.session.user.role === "staff" ? req.session.user.id : null,
      patient: resolvedPatientName,
      from: from.trim(),
      to: to.trim(),
      reason: reason.trim(),
      priority,
      status,
      time: time?.trim() || "",
    });

    res.status(201).json(transfer);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// Update transfer status (allowlisted fields)
const updateStaffTransfer = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid transfer ID." });
    }

    const body = req.body || {};
    const updates = {};
    for (const field of ["status", "priority", "reason", "from", "to", "time"]) {
      if (body[field] !== undefined) {
        updates[field] = typeof body[field] === "string" ? body[field].trim() : body[field];
      }
    }

    if (updates.from && updates.to && updates.from === updates.to) {
      return res.status(400).json({
        message: "Source and destination wards must be different.",
      });
    }

    if (!Object.keys(updates).length) {
      return res.status(400).json({ message: "No valid transfer updates provided." });
    }

    const transfer = await StaffTransfer.findByIdAndUpdate(
      req.params.id,
      updates,
      { new: true, runValidators: true }
    );

    if (!transfer) {
      return res.status(404).json({
        message: "Staff transfer not found",
      });
    }

    res.status(200).json(transfer);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// Delete a staff transfer
const deleteStaffTransfer = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid transfer ID." });
    }

    const transfer = await StaffTransfer.findByIdAndDelete(req.params.id);

    if (!transfer) {
      return res.status(404).json({
        message: "Staff transfer not found",
      });
    }

    res.status(200).json({
      message: "Staff transfer deleted successfully",
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getStaffTransfers,
  addStaffTransfer,
  updateStaffTransfer,
  deleteStaffTransfer,
};
