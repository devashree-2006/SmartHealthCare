const mongoose = require("mongoose");

const admissionHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ["Admitted", "Transferred", "Discharged", "Cancelled"],
      required: true,
    },
    bedId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Bed",
      default: null,
    },
    bedNumber: {
      type: String,
      default: "",
    },
    changedBy: {
      type: String,
      default: "System",
    },
    changedByRole: {
      type: String,
      default: "system",
    },
    note: {
      type: String,
      default: "",
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const admissionSchema = new mongoose.Schema(
  {
    admissionCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Patient",
      required: true,
    },
    attendingDoctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Doctor",
      required: true,
      index: true,
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      default: null,
    },
    wardId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Ward",
      default: null,
    },
    bedId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Bed",
      required: true,
    },
    bedNumber: {
      type: String,
      required: true,
      trim: true,
    },
    admittedBy: {
      userId: { type: String, required: true },
      name: { type: String, required: true },
      role: {
        type: String,
        enum: ["admin", "staff", "doctor"],
        required: true,
      },
    },
    admissionReason: {
      type: String,
      required: true,
      trim: true,
    },
    diagnosis: {
      type: String,
      default: "",
      trim: true,
    },
    priority: {
      type: String,
      enum: ["Routine", "Urgent", "Critical"],
      default: "Urgent",
    },
    status: {
      type: String,
      enum: ["Admitted", "Transferred", "Discharged", "Cancelled"],
      default: "Admitted",
      index: true,
    },
    admittedAt: {
      type: Date,
      default: Date.now,
    },
    dischargedAt: {
      type: Date,
      default: null,
    },
    dischargeSummary: {
      type: String,
      default: "",
      trim: true,
    },
    history: {
      type: [admissionHistorySchema],
      default: [],
    },
  },
  { timestamps: true }
);

// Prevent duplicate active admissions for the same patient or same bed
admissionSchema.index(
  { patientId: 1 },
  {
    name: "uniq_active_patient_admission",
    unique: true,
    partialFilterExpression: { status: "Admitted" },
  }
);
admissionSchema.index(
  { bedId: 1 },
  {
    name: "uniq_active_bed_admission",
    unique: true,
    partialFilterExpression: { status: "Admitted" },
  }
);

module.exports = mongoose.model("Admission", admissionSchema);
