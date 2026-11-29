const mongoose = require("mongoose");

const departmentSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    category: {
      type: String,
      enum: ["Clinical", "Emergency", "Diagnostics", "Services", "Inpatient"],
      default: "Clinical",
    },
    description: {
      type: String,
      default: "",
      trim: true,
    },
    floor: {
      type: String,
      default: "Ground Floor",
      trim: true,
    },
    roomCode: {
      type: String,
      default: "",
      trim: true,
    },
    directions: {
      type: [String],
      default: [],
    },
    accessible: {
      type: Boolean,
      default: true,
    },
    hospitalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Hospital",
      default: null,
      index: true,
    },
    headDoctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Doctor",
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Department", departmentSchema);
