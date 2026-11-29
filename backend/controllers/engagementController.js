const mongoose = require("mongoose");
const Notification = require("../models/Notification");
const Feedback = require("../models/Feedback");
const EmergencyAlert = require("../models/EmergencyAlert");
const logActivity = require("../utils/logActivity");

// --- NOTIFICATIONS ---

const listNotifications = async (req, res) => {
  try {
    const { role, id } = req.session.user;
    const orFilters = [{ targetRole: "all" }, { targetRole: role }];

    const recipientFilter = [
      { recipientId: null },
      ...(mongoose.isValidObjectId(id) ? [{ recipientId: id }] : []),
    ];

    const notifications = await Notification.find({
      $and: [{ $or: orFilters }, { $or: recipientFilter }],
    })
      .sort({ createdAt: -1 })
      .limit(25);

    res.json(
      notifications.map((n) => ({
        ...n.toObject(),
        isRead: n.readBy.includes(String(id)),
      }))
    );
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const createNotification = async (req, res) => {
  try {
    const { title, message, type, targetRole, recipientId, recipientModel, link } =
      req.body || {};

    if (!title?.trim() || !message?.trim() || !targetRole) {
      return res
        .status(400)
        .json({ message: "Title, message and targetRole are required." });
    }

    const notification = await Notification.create({
      title: title.trim(),
      message: message.trim(),
      type: type || "info",
      targetRole,
      recipientId:
        recipientId && mongoose.isValidObjectId(recipientId) ? recipientId : null,
      recipientModel: recipientModel || null,
      link: link?.trim() || "",
    });

    res.status(201).json(notification);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const markNotificationRead = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid notification ID." });
    }
    const { id } = req.session.user;
    const notification = await Notification.findByIdAndUpdate(
      req.params.id,
      { $addToSet: { readBy: String(id) } },
      { new: true }
    );
    if (!notification) {
      return res.status(404).json({ message: "Notification not found." });
    }
    res.json({ ...notification.toObject(), isRead: true });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// --- FEEDBACK ---

const listFeedback = async (req, res) => {
  try {
    const { role, id } = req.session.user;
    const filter = role === "patient" ? { patientId: id } : {};
    const items = await Feedback.find(filter)
      .populate("patientId", "fullName patientCode")
      .sort({ createdAt: -1 });
    res.json(items);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const createFeedback = async (req, res) => {
  try {
    const { category, rating, comment } = req.body || {};
    if (!category || !rating || !comment?.trim()) {
      return res
        .status(400)
        .json({ message: "Category, rating and comment are required." });
    }

    const item = await Feedback.create({
      patientId: req.session.user.id,
      category,
      rating: Number(rating),
      comment: comment.trim(),
    });
    res.status(201).json(item);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const reviewFeedback = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid feedback ID." });
    }
    const { status, adminNotes } = req.body || {};
    const updates = {};
    if (status && ["Submitted", "Reviewed"].includes(status)) {
      updates.status = status;
    }
    if (adminNotes !== undefined) {
      updates.adminNotes = String(adminNotes).trim();
    }
    const updated = await Feedback.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });
    if (!updated) return res.status(404).json({ message: "Feedback not found." });
    res.json(updated);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// --- EMERGENCY ALERTS ---

const listEmergencyAlerts = async (req, res) => {
  try {
    const { role, id } = req.session.user;
    const filter = role === "patient" ? { patientId: id } : {};
    const alerts = await EmergencyAlert.find(filter)
      .populate("patientId", "fullName phone patientCode")
      .sort({ createdAt: -1 });
    res.json(alerts);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const createEmergencyAlert = async (req, res) => {
  try {
    const { emergencyType, location, details } = req.body || {};
    if (!emergencyType?.trim() || !location?.trim() || !details?.trim()) {
      return res.status(400).json({
        message: "Emergency type, location and details are required.",
      });
    }

    const alert = await EmergencyAlert.create({
      patientId: req.session.user.id,
      emergencyType: emergencyType.trim(),
      location: location.trim(),
      details: details.trim(),
    });

    await logActivity({
      action: "CREATE",
      module: "Emergency Support",
      description: `Emergency alert submitted (${alert.emergencyType} at ${alert.location})`,
      recordId: alert._id.toString(),
      performedBy: "Patient",
    });

    res.status(201).json(alert);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const updateEmergencyAlertStatus = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid emergency alert ID." });
    }
    const { status } = req.body || {};
    if (!["Active", "Acknowledged", "Resolved"].includes(status)) {
      return res.status(400).json({ message: "Invalid alert status." });
    }
    const updated = await EmergencyAlert.findByIdAndUpdate(
      req.params.id,
      {
        status,
        handledBy:
          req.session.user.name || req.session.user.email || req.session.user.role,
      },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ message: "Emergency alert not found." });
    res.json(updated);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

module.exports = {
  listNotifications,
  createNotification,
  markNotificationRead,
  listFeedback,
  createFeedback,
  reviewFeedback,
  listEmergencyAlerts,
  createEmergencyAlert,
  updateEmergencyAlertStatus,
};
