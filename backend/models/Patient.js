const mongoose = require("mongoose");

const patientSchema = new mongoose.Schema(
  {
    patientCode: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      uppercase: true,
    },

    fullName: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      required: true,
      select: false,
    },

    phone: {
      type: String,
      default: "",
      trim: true,
    },

    age: {
      type: Number,
      min: 0,
    },

    dateOfBirth: {
      type: String,
      default: "",
      trim: true,
    },

    gender: {
      type: String,
      enum: ["Male", "Female", "Other", ""],
      default: "",
    },

    address: {
      type: String,
      default: "",
      trim: true,
    },

    bloodGroup: {
      type: String,
      default: "",
      trim: true,
    },

    medicalHistory: {
      type: String,
      default: "",
    },

    emergencyContact: {
      name: { type: String, default: "", trim: true },
      phone: { type: String, default: "", trim: true },
      relationship: { type: String, default: "", trim: true },
    },

    isEmailVerified: {
      type: Boolean,
      default: true,
      index: true,
    },

    emailVerifiedAt: {
      type: Date,
      default: null,
    },

    role: {
      type: String,
      default: "patient",
      immutable: true,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("Patient", patientSchema);
