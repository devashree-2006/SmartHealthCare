const mongoose = require("mongoose");
const ManualAlert = require("../models/ManualAlert");
const logActivity = require("../utils/logActivity");

const getActorLabel = (req) =>
  req.session?.user?.name || req.session?.user?.email || "Administrator";

// Create a manual alert
const createManualAlert = async (req, res) => {
  try {
    const { title, department, severity, description, status } = req.body || {};

    if (!title || !department || !severity || !description) {
      return res.status(400).json({
        message: "Please fill in all required fields",
      });
    }

    const newAlert = await ManualAlert.create({
      title,
      department,
      severity,
      description,
      status: status || "Active",
    });

    await logActivity({
      action: "CREATE",
      module: "Bottleneck Alerts",
      description: `Created manual ${newAlert.severity} alert: ${newAlert.title}`,
      recordId: newAlert._id.toString(),
      performedBy: getActorLabel(req),
    });

    res.status(201).json({
      message: "Manual alert created successfully",
      alert: {
        id: newAlert._id.toString(),
        title: newAlert.title,
        department: newAlert.department,
        severity: newAlert.severity,
        description: newAlert.description,
        status: newAlert.status,
        time: newAlert.createdAt.toISOString(),
        source: "Manual",
      },
    });
  } catch (error) {
    const statusCode =
      error.name === "ValidationError" || error.name === "CastError" ? 400 : 500;
    res.status(statusCode).json({ message: error.message });
  }
};

// Delete a manual alert
const deleteManualAlert = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid manual alert ID." });
    }

    const deletedAlert = await ManualAlert.findByIdAndDelete(req.params.id);

    if (!deletedAlert) {
      return res.status(404).json({
        message: "Manual alert not found",
      });
    }

    await logActivity({
      action: "DELETE",
      module: "Bottleneck Alerts",
      description: `Deleted manual alert: ${deletedAlert.title}`,
      recordId: deletedAlert._id.toString(),
      performedBy: getActorLabel(req),
    });

    res.status(200).json({
      message: "Manual alert deleted successfully",
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  createManualAlert,
  deleteManualAlert,
};