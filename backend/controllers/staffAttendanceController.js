const mongoose = require("mongoose");
const StaffAttendance = require("../models/StaffAttendance");
const Staff = require("../models/Staff");

// Get attendance records (isolated to logged-in staff member; admin sees all or filtered by staffId)
const getAttendance = async (req, res) => {
  try {
    const { role, id } = req.session.user;
    const filter = {};

    if (role === "staff") {
      filter.staffId = id;
    } else if (req.query.staffId && mongoose.isValidObjectId(req.query.staffId)) {
      filter.staffId = req.query.staffId;
    }

    const records = await StaffAttendance.find(filter)
      .populate("staffId", "staffId name role department shift")
      .sort({ createdAt: -1 });
    res.status(200).json(records);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Create attendance record (staff-isolated + allowlisted)
const createAttendance = async (req, res) => {
  try {
    const { role, id } = req.session.user;
    const { date, checkIn, checkOut, status, notes, staffId: bodyStaffId } =
      req.body || {};

    const targetStaffId = role === "staff" ? id : bodyStaffId;
    if (!targetStaffId || !mongoose.isValidObjectId(targetStaffId)) {
      return res.status(400).json({ message: "Valid staffId is required." });
    }
    if (!date?.trim()) {
      return res.status(400).json({ message: "Attendance date is required." });
    }

    const staff = await Staff.findById(targetStaffId).select("shift");
    if (!staff) {
      return res.status(404).json({ message: "Staff member not found." });
    }

    const existing = await StaffAttendance.findOne({
      staffId: targetStaffId,
      date: date.trim(),
    });
    if (existing) {
      return res
        .status(409)
        .json({ message: "Attendance record already exists for this date." });
    }

    const record = await StaffAttendance.create({
      staffId: targetStaffId,
      date: date.trim(),
      shift: staff.shift,
      checkIn: checkIn?.trim() || "",
      checkOut: checkOut?.trim() || "",
      status: status || "Present",
      notes: notes?.trim() || "",
    });

    res.status(201).json(record);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// Update attendance record (staff-isolated + allowlisted)
const updateAttendance = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid attendance ID." });
    }

    const { role, id } = req.session.user;
    const body = req.body || {};
    const updates = {};
    const allowed =
      role === "staff"
        ? ["checkOut", "notes"]
        : ["checkIn", "checkOut", "status", "notes"];

    for (const field of allowed) {
      if (body[field] !== undefined) {
        updates[field] = typeof body[field] === "string" ? body[field].trim() : body[field];
      }
    }

    if (!Object.keys(updates).length) {
      return res.status(400).json({ message: "No valid attendance fields provided." });
    }

    const filter =
      role === "staff"
        ? { _id: req.params.id, staffId: id }
        : { _id: req.params.id };

    const record = await StaffAttendance.findOneAndUpdate(filter, updates, {
      new: true,
      runValidators: true,
    });

    if (!record) {
      return res.status(404).json({ message: "Attendance record not found" });
    }

    res.status(200).json(record);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

module.exports = {
  getAttendance,
  createAttendance,
  updateAttendance,
};
