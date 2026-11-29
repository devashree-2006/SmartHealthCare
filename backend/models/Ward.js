const mongoose = require("mongoose");

const wardSchema = new mongoose.Schema(
  {
    wardCode: {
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
    wardType: {
      type: String,
      required: true,
      enum: ["General", "ICU", "Private", "Emergency"],
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      default: null,
      index: true,
    },
    hospitalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Hospital",
      default: null,
    },
    floor: {
      type: String,
      default: "First Floor",
      trim: true,
    },
    capacity: {
      type: Number,
      min: 0,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Ward", wardSchema);
