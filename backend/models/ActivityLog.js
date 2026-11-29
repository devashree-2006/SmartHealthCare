const mongoose = require("mongoose");

const activityLogSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      required: true,
      enum: ["CREATE", "UPDATE", "DELETE"],
    },

    module: {
      type: String,
      required: true,
      enum: [
        "Admin Management",
        "Doctor Management",
        "Bottleneck Alerts",
        "Bed Management",
        "Staff Management",
        "External Hospitals",
        "Bed Availability",
        "Hospital Referrals",
        "Departments",
        "Wards",
        "Admissions",
        "Bed Allocation",
        "Medical Records",
        "Prescriptions",
        "Patient Management",
        "Appointment Management",
        "Emergency Support",
      ],
    },

    description: {
      type: String,
      required: true,
      trim: true,
    },

    recordId: {
      type: String,
      default: null,
    },

    performedBy: {
      type: String,
      default: "Administrator",
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("ActivityLog", activityLogSchema);
