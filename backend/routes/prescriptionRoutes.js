const express = require("express");
const requireRole = require("../middleware/authMiddleware");
const {
  listMyPrescriptions,
  listPrescriptions,
  createPrescription,
  updatePrescriptionStatus,
} = require("../controllers/clinicalController");

const router = express.Router();

router.get("/mine", requireRole("patient"), listMyPrescriptions);
router.get(
  "/",
  requireRole("patient", "doctor", "staff", "admin"),
  listPrescriptions
);
router.post("/", requireRole("doctor"), createPrescription);
router.patch(
  "/:id/status",
  requireRole("doctor", "admin"),
  updatePrescriptionStatus
);

module.exports = router;
