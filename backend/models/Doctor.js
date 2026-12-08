const mongoose = require("mongoose");

const doctorSchema = new mongoose.Schema(
  {
    doctorCode: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      uppercase: true,
    },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, select: false },
    phone: { type: String, default: "", trim: true },
    specialization: { type: String, required: true, trim: true },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      default: null,
      index: true,
    },
    qualification: { type: String, default: "", trim: true },
    experience: { type: Number, min: 0, default: 0 },
    hospital: { type: String, default: "CareSync Main Hospital", trim: true },
    hospitalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Hospital",
      default: null,
      index: true,
    },
    isActive: { type: Boolean, default: true },
    availability: {
      startTime: { type: String, default: "09:00", trim: true },
      endTime: { type: String, default: "17:00", trim: true },
      workingDays: {
        type: [Number],
        default: [1, 2, 3, 4, 5, 6],
      },
    },
    role: { type: String, default: "doctor", immutable: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Doctor", doctorSchema);
