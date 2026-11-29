const mongoose = require("mongoose");

const hospitalSchema = new mongoose.Schema(
  {
    hospitalCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    normalizedName: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    isInternal: {
      type: Boolean,
      default: false,
    },
    address: {
      type: String,
      required: true,
      trim: true,
    },
    location: {
      type: String,
      required: true,
      trim: true,
    },
    coordinates: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
    },
    distanceKm: {
      type: Number,
      min: 0,
      default: null,
    },
    contactNumber: {
      type: String,
      required: true,
      trim: true,
    },
    contactEmail: {
      type: String,
      default: "",
      trim: true,
      lowercase: true,
    },
    departments: {
      type: [String],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    apiIntegration: {
      enabled: { type: Boolean, default: false },
      providerType: {
        type: String,
        enum: ["manual", "partner_portal", "external_api"],
        default: "manual",
      },
      endpointUrl: { type: String, default: "", trim: true },
      lastSyncedAt: { type: Date, default: null },
    },
    createdBy: {
      type: String,
      default: "Administrator",
    },
  },
  {
    timestamps: true,
  }
);

hospitalSchema.pre("validate", function () {
  if (this.name) {
    this.normalizedName = this.name.trim().toLowerCase();
  }
});

module.exports = mongoose.model("Hospital", hospitalSchema);
