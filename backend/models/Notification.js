const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ["info", "success", "warning", "danger"],
      default: "info",
    },
    targetRole: {
      type: String,
      enum: ["all", "admin", "doctor", "staff", "patient"],
      required: true,
      index: true,
    },
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
      index: true,
    },
    recipientModel: {
      type: String,
      enum: ["Admin", "Doctor", "Staff", "Patient", null],
      default: null,
    },
    readBy: {
      type: [String],
      default: [],
    },
    link: {
      type: String,
      default: "",
      trim: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Notification", notificationSchema);
