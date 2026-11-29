const mongoose = require("mongoose");

const BED_CATEGORIES = [
  "General Ward",
  "ICU",
  "Emergency",
  "Private Room",
  "Other",
];

const hospitalBedAvailabilitySchema = new mongoose.Schema(
  {
    hospitalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
      index: true,
    },
    category: {
      type: String,
      required: true,
      enum: BED_CATEGORIES,
    },
    totalBeds: {
      type: Number,
      required: true,
      min: 0,
    },
    occupiedBeds: {
      type: Number,
      required: true,
      min: 0,
    },
    availableBeds: {
      type: Number,
      required: true,
      min: 0,
    },
    lastUpdatedAt: {
      type: Date,
      default: Date.now,
    },
    verificationStatus: {
      type: String,
      enum: ["Verified", "Pending Verification", "Stale"],
      default: "Verified",
    },
    dataSource: {
      type: String,
      enum: [
        "Manual Admin Update",
        "Manual Staff Update",
        "Partner Portal",
        "External API",
      ],
      default: "Manual Admin Update",
    },
    isReportedOnly: {
      type: Boolean,
      default: true,
    },
    updatedBy: {
      id: { type: String, default: "" },
      name: { type: String, default: "Administrator" },
      role: { type: String, default: "admin" },
    },
    notes: {
      type: String,
      default: "",
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

hospitalBedAvailabilitySchema.index(
  { hospitalId: 1, category: 1 },
  { unique: true }
);

hospitalBedAvailabilitySchema.pre("validate", function () {
  const total = Number(this.totalBeds);
  const occupied = Number(this.occupiedBeds);

  if (!Number.isInteger(total) || total < 0) {
    throw new Error("Total beds must be a non-negative integer.");
  }
  if (!Number.isInteger(occupied) || occupied < 0) {
    throw new Error("Occupied beds must be a non-negative integer.");
  }
  if (occupied > total) {
    throw new Error("Occupied beds cannot exceed total bed capacity.");
  }

  this.availableBeds = total - occupied;
});

const HospitalBedAvailability = mongoose.model(
  "HospitalBedAvailability",
  hospitalBedAvailabilitySchema
);

module.exports = HospitalBedAvailability;
module.exports.BED_CATEGORIES = BED_CATEGORIES;
