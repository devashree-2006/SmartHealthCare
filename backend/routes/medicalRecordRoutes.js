const express = require("express");
const requireRole = require("../middleware/authMiddleware");
const {
  listMyMedicalRecords,
  listMedicalRecords,
  createMedicalRecord,
} = require("../controllers/clinicalController");

const router = express.Router();

router.get("/mine", requireRole("patient"), listMyMedicalRecords);
router.get(
  "/",
  requireRole("patient", "doctor", "staff", "admin"),
  listMedicalRecords
);
router.post("/", requireRole("doctor", "admin"), createMedicalRecord);

module.exports = router;
