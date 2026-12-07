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

const handoverSchema = new mongoose.Schema(
  {
    doctorId: { type: mongoose.Schema.Types.ObjectId, ref: "Doctor", required: true, index: true },
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: "Patient", default: null },
    patientName: { type: String, required: true, trim: true },
    condition: { type: String, required: true, trim: true },
    treatment: { type: String, default: "" },
    followUp: { type: String, default: "" },
    notes: { type: String, default: "" },
    sharedWith: { type: [handoverShareSchema], default: [] },
  },
  { timestamps: true }
);

handoverSchema.index({ "sharedWith.doctorId": 1, createdAt: -1 });

module.exports = mongoose.model("Handover", handoverSchema);
