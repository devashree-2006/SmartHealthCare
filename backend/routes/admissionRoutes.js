const express = require("express");
const requireRole = require("../middleware/authMiddleware");
const {
  listAdmissions,
  createAdmission,
  transferAdmissionBed,
  dischargeAdmission,
} = require("../controllers/admissionController");

const router = express.Router();

router.get(
  "/",
  requireRole("patient", "doctor", "staff", "admin"),
  listAdmissions
);
router.post("/", requireRole("staff", "admin", "doctor"), createAdmission);
router.patch(
  "/:id/transfer-bed",
  requireRole("staff", "admin"),
  transferAdmissionBed
);
router.patch(
  "/:id/discharge",
  requireRole("staff", "admin", "doctor"),
  dischargeAdmission
);

module.exports = router;
