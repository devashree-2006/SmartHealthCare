const mongoose = require("mongoose");

const staffTaskSchema = new mongoose.Schema(
  {
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Staff",
      default: null,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    department: {
      type: String,
      required: true,
      trim: true,
    },
    priority: {
      type: String,
      enum: ["High", "Medium", "Low"],
      default: "Medium",
    },
    status: {
      type: String,
      enum: ["Pending", "In Progress", "Completed"],
      default: "Pending",
    },
    due: {
      type: String,
      default: "",
    },
    createdBy: {
      type: String,
      default: "Administrator",
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("StaffTask", staffTaskSchema);
