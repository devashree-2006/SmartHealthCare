const mongoose = require("mongoose");

const appointmentSchema = new mongoose.Schema(
  {
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: "Patient", required: true, index: true },
    doctorId: { type: mongoose.Schema.Types.ObjectId, ref: "Doctor", required: true, index: true },
    appointmentDate: { type: String, required: true },
    appointmentTime: { type: String, required: true },
    startTimeUtc: { type: Date, default: null, index: true },
    endTimeUtc: { type: Date, default: null, index: true },
    durationMinutes: { type: Number, default: 30, immutable: true },
    timezone: { type: String, default: "Asia/Kolkata" },
    type: { type: String, default: "Consultation", trim: true },
    reason: { type: String, default: "", trim: true },
    status: {
      type: String,
      enum: ["Waiting", "Confirmed", "Rejected", "Completed", "Cancelled"],
      default: "Waiting",
    },
  },
  { timestamps: true }
);

// Prevent overlapping exact start-time double bookings at DB level for active reserved statuses
appointmentSchema.index(
  { doctorId: 1, startTimeUtc: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ["Waiting", "Confirmed"] },
      startTimeUtc: { $type: "date" },
    },
  }
);

appointmentSchema.index({ doctorId: 1, status: 1, startTimeUtc: 1, endTimeUtc: 1 });

module.exports = mongoose.model("Appointment", appointmentSchema);
