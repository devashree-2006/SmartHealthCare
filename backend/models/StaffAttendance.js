const mongoose = require("mongoose");

const staffAttendanceSchema = new mongoose.Schema(
  {
    staffId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Staff",
      required: true,
      index: true,
    },
    date: {
      type: String,
      required: true,
      trim: true,
    },
    shift: {
      type: String,
      default: "",
      trim: true,
    },
    checkIn: {
      type: String,
      default: "",
      trim: true,
    },
    checkOut: {
      type: String,
      default: "",
      trim: true,
    },
    status: {
      type: String,
      enum: ["Present", "Half Day", "On Leave"],
      default: "Present",
    },
    notes: {
      type: String,
      default: "",
      trim: true,
    },
  },
  { timestamps: true }
);

staffAttendanceSchema.index({ staffId: 1, date: 1 }, { unique: true });

module.exports = mongoose.model("StaffAttendance", staffAttendanceSchema);
