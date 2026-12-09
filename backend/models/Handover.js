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
    hospitalInfo: {
      name: { type: String, default: "CareSync Hospital" },
      address: { type: String, default: "" },
      contactNumber: { type: String, default: "" },
      contactEmail: { type: String, default: "" },
    },
    patientInformation: {
      patientName: { type: String, default: "Not Available" },
      patientCode: { type: String, default: "Not Available" },
      age: { type: String, default: "Not Available" },
      gender: { type: String, default: "Not Available" },
      ageAndSex: { type: String, default: "Not Available" },
      address: { type: String, default: "Not Available" },
      admissionCode: { type: String, default: "Not Available" },
      department: { type: String, default: "Not Available" },
      assignedDoctor: { type: String, default: "Not Available" },
      admissionDateTime: { type: String, default: "Not Available" },
      handoverDateTime: { type: String, default: "" },
      wardAndBed: { type: String, default: "Not Available" },
    },
    clinicalInformation: {
      consultantName: { type: String, default: "Not Available" },
      finalDiagnosis: { type: String, default: "Not Available" },
      allergies: { type: String, default: "Not Available" },
      chiefComplaints: { type: String, default: "Not Available" },
      generalExaminationAndVitals: { type: String, default: "Not Available" },
      systemicExamination: { type: String, default: "Not Available" },
      labInvestigations: { type: String, default: "Not Available" },
      otherInvestigations: { type: String, default: "Not Available" },
      treatmentAndHospitalCourse: { type: String, default: "Not Available" },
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
      treatingDoctor: { type: String, default: "Not Available" },
      handedOverBy: { type: String, default: "Not recorded" },
      receivedBy: { type: String, default: "Pending assignment" },
      handoverDateTime: { type: String, default: "" },
      reviewStatus: { type: String, default: "Reviewed & Approved by Clinician" },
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
