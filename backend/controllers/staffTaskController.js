const mongoose = require("mongoose");
const StaffTask = require("../models/StaffTask");
const Staff = require("../models/Staff");
const Notification = require("../models/Notification");

// Get staff tasks (isolated to logged-in staff member; admin sees all or filtered by staffId)
const getStaffTasks = async (req, res) => {
  try {
    const { role, id } = req.session.user;
    const filter = {};

    if (role === "staff") {
      filter.assignedTo = id;
    } else if (req.query.staffId && mongoose.isValidObjectId(req.query.staffId)) {
      filter.assignedTo = req.query.staffId;
    }

    const tasks = await StaffTask.find(filter)
      .populate("assignedTo", "staffId name role department shift")
      .sort({ createdAt: -1 });
    res.status(200).json(tasks);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Add a new staff task (allowlisted fields)
const addStaffTask = async (req, res) => {
  try {
    const { role, id } = req.session.user;
    const { title, department, priority, status, due, assignedTo } = req.body || {};

    if (!title?.trim() || !department?.trim()) {
      return res.status(400).json({ message: "Task title and department are required." });
    }

    let targetStaffId = role === "staff" ? id : assignedTo || null;
    if (targetStaffId) {
      if (!mongoose.isValidObjectId(targetStaffId)) {
        return res.status(400).json({ message: "Invalid assignedTo staff ID." });
      }
      const staffExists = await Staff.exists({ _id: targetStaffId });
      if (!staffExists) {
        return res.status(404).json({ message: "Assigned staff member not found." });
      }
    }

    const task = await StaffTask.create({
      assignedTo: targetStaffId,
      title: title.trim(),
      department: department.trim(),
      priority,
      status,
      due: due?.trim() || "",
      createdBy: role === "admin" ? "Administrator" : "Hospital Staff",
    });

    if (targetStaffId) {
      await Notification.create({
        title: "New task assigned",
        message: `${title.trim()}${due?.trim() ? ` - Due: ${due.trim()}` : ""}`,
        type: "info",
        targetRole: "staff",
        recipientId: targetStaffId,
        recipientModel: "Staff",
        link: "/staff/tasks",
      });
    }

    res.status(201).json(task);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// Update a staff task (strict allowlist + ownership check for staff)
const updateStaffTask = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid task ID." });
    }

    const { role, id } = req.session.user;
    const body = req.body || {};
    const updates = {};

    const allowed =
      role === "staff"
        ? ["status"]
        : ["title", "department", "priority", "status", "due", "assignedTo"];

    for (const field of allowed) {
      if (body[field] !== undefined) {
        updates[field] = typeof body[field] === "string" ? body[field].trim() : body[field];
      }
    }

    if (!Object.keys(updates).length) {
      return res.status(400).json({ message: "No valid task updates provided." });
    }

    if (updates.assignedTo !== undefined) {
      if (!mongoose.isValidObjectId(updates.assignedTo)) {
        return res.status(400).json({ message: "Invalid assignedTo staff ID." });
      }
      const staffExists = await Staff.exists({ _id: updates.assignedTo });
      if (!staffExists) {
        return res.status(404).json({ message: "Assigned staff member not found." });
      }
    }

    const filter =
      role === "staff"
        ? { _id: req.params.id, assignedTo: id }
        : { _id: req.params.id };

    const task = await StaffTask.findOneAndUpdate(filter, updates, {
      new: true,
      runValidators: true,
    });

    if (!task) {
      return res.status(404).json({ message: "Staff task not found" });
    }

    if (role === "admin" && updates.assignedTo) {
      await Notification.create({
        title: "Task reassigned",
        message: `${task.title}${task.due ? ` - Due: ${task.due}` : ""}`,
        type: "info",
        targetRole: "staff",
        recipientId: task.assignedTo,
        recipientModel: "Staff",
        link: "/staff/tasks",
      });
    }

    res.status(200).json(task);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// Delete a staff task (ownership check for staff)
const deleteStaffTask = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid task ID." });
    }

    const { role, id } = req.session.user;
    const filter =
      role === "staff"
        ? { _id: req.params.id, assignedTo: id }
        : { _id: req.params.id };

    const task = await StaffTask.findOneAndDelete(filter);

    if (!task) {
      return res.status(404).json({ message: "Staff task not found" });
    }

    res.status(200).json({ message: "Staff task deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getStaffTasks,
  addStaffTask,
  updateStaffTask,
  deleteStaffTask,
};
