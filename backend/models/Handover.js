const mongoose = require("mongoose");

const handoverShareSchema = new mongoose.Schema(
  {
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Doctor",
      required: true,
    },
    sharedAt: { type: Date, default: Date.now },
    note: { type: String, default: "", trim: true },
  },
  { _id: false }
);

const sbarSectionSchema = new mongoose.Schema(
  {
    patientInformation: {
      patientName: { type: String, default: "Not recorded" },
      patientCode: { type: String, default: "Not recorded" },
      age: { type: String, default: "Not recorded" },
      gender: { type: String, default: "Not recorded" },
      department: { type: String, default: "Not recorded" },
      assignedDoctor: { type: String, default: "Not recorded" },
      admissionDateTime: { type: String, default: "Not recorded" },
      wardAndBed: { type: String, default: "Not recorded" },
    },
    situation: {
      currentCondition: { type: String, default: "Not recorded" },
      primaryDiagnosis: { type: String, default: "Not recorded" },
      reasonForAdmission: { type: String, default: "Not recorded" },
      clinicalStatus: { type: String, default: "Not recorded" },
    },
    background: {
      medicalHistory: { type: String, default: "Not recorded" },
      knownAllergies: { type: String, default: "Not recorded" },
      previousSurgeries: { type: String, default: "Not recorded" },
      currentMedications: { type: String, default: "Not recorded" },
      investigationReports: { type: String, default: "Not recorded" },
    },
    assessment: {
      latestVitals: { type: String, default: "Not recorded" },
      clinicalObservations: { type: String, default: "Not recorded" },
      testResults: { type: String, default: "Not recorded" },
      conditionChanges: { type: String, default: "Not recorded" },
      pendingInvestigations: { type: String, default: "Not recorded" },
    },
    recommendation: {
      treatmentAndMedications: { type: String, default: "Not recorded" },
      pendingTestsAndProcedures: { type: String, default: "Not recorded" },
      followUpRequirements: { type: String, default: "Not recorded" },
      monitoringInstructions: { type: String, default: "Not recorded" },
      nextShiftTasks: { type: String, default: "Not recorded" },
    },
    handoverDetails: {
      handedOverBy: { type: String, default: "Not recorded" },
      receivedBy: { type: String, default: "Pending assignment" },
      handoverDateTime: { type: String, default: "" },
      reviewStatus: { type: String, default: "Reviewed & Saved" },
    },
  },
  { _id: false }
);

const handoverSchema = new mongoose.Schema(
  {
    doctorId: { type: mongoose.Schema.Types.ObjectId, ref: "Doctor", required: true, index: true },
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: "Patient", default: null },
    patientName: { type: String, required: true, trim: true },
    condition: { type: String, required: true, trim: true },
    treatment: { type: String, default: "" },
    followUp: { type: String, default: "" },
    notes: { type: String, default: "" },
    aiGenerated: { type: Boolean, default: false },
    reviewStatus: {
      type: String,
      enum: ["Manual Entry", "AI Reviewed & Saved", "Pending Review"],
      default: "Manual Entry",
    },
    sbarReport: { type: sbarSectionSchema, default: null },
    sharedWith: { type: [handoverShareSchema], default: [] },
  },
  { timestamps: true }
);

handoverSchema.index({ "sharedWith.doctorId": 1, createdAt: -1 });

module.exports = mongoose.model("Handover", handoverSchema);
