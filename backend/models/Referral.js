const mongoose = require("mongoose");
const { BED_CATEGORIES } = require("./HospitalBedAvailability");

const REFERRAL_STATUSES = [
  "Pending",
  "Accepted",
  "Rejected",
  "Transfer In Progress",
  "Completed",
  "Cancelled",
];

const referralHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: REFERRAL_STATUSES,
      required: true,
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

const referralSchema = new mongoose.Schema(
  {
    referralCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Patient",
      required: true,
      index: true,
    },
    sourceHospitalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
    },
    destinationHospitalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
      index: true,
    },
    requiredBedCategory: {
      type: String,
      enum: BED_CATEGORIES,
      required: true,
    },
    referralReason: {
      type: String,
      required: true,
      trim: true,
    },
    clinicalPriority: {
      type: String,
      enum: ["Routine", "Urgent", "Critical"],
      default: "Urgent",
    },
    referredBy: {
      userId: { type: String, required: true },
      name: { type: String, required: true },
      role: {
        type: String,
        enum: ["doctor", "staff", "admin"],
        required: true,
      },
    },
    status: {
      type: String,
      enum: REFERRAL_STATUSES,
      default: "Pending",
      index: true,
    },
    bedReserved: {
      type: Boolean,
      default: false,
    },
    availabilityCheckedAt: {
      type: Date,
      default: null,
    },
    availabilityNote: {
      type: String,
      default: "",
      trim: true,
    },
    decisionNotes: {
      type: String,
      default: "",
      trim: true,
    },
    partnerContactName: {
      type: String,
      default: "",
      trim: true,
    },
    requestedAt: {
      type: Date,
      default: Date.now,
    },
    history: {
      type: [referralHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

referralSchema.index(
  { patientId: 1 },
  {
    name: "uniq_active_referral_per_patient",
    unique: true,
    partialFilterExpression: {
      status: { $in: ["Pending", "Accepted", "Transfer In Progress"] },
    },
  }
);

const Referral = mongoose.model("Referral", referralSchema);
module.exports = Referral;
module.exports.REFERRAL_STATUSES = REFERRAL_STATUSES;
