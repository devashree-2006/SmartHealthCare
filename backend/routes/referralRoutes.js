const express = require("express");
const requireRole = require("../middleware/authMiddleware");
const {
  listPatientsForReferral,
  listReferrals,
  createReferral,
  updateReferralStatus,
} = require("../controllers/referralController");

const router = express.Router();

// Patients available for Doctor/Staff referral selection
router.get(
  "/patients",
  requireRole("doctor", "staff", "admin"),
  listPatientsForReferral
);

// List referrals (Patients see their own only; Doctor/Staff/Admin see role-scoped referrals)
router.get(
  "/",
  requireRole("patient", "doctor", "staff", "admin"),
  listReferrals
);

// Initiate a referral request (Doctor, Staff, Admin only)
router.post(
  "/",
  requireRole("doctor", "staff", "admin"),
  createReferral
);

// Update referral status (accept/reject/transfer/complete/cancel)
router.patch(
  "/:id/status",
  requireRole("doctor", "staff", "admin"),
  updateReferralStatus
);

module.exports = router;
