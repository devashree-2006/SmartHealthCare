const express = require("express");
const rateLimit = require("express-rate-limit");
const router = express.Router();

const {
  registerPatient,
  verifyEmailOtp,
  resendEmailOtp,
  registerPatientByStaff,
  listPatients,
  getPatientById,
  updatePatientByStaff,
  loginPatient,
  getPatientProfile,
  updatePatientProfile,
  logoutPatient,
} = require("../controllers/patientController");

const requireRole = require("../middleware/authMiddleware");

const otpRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.OTP_RATE_LIMIT_MAX || 30),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message:
      "Too many registration or OTP verification requests. Please wait a few minutes and try again.",
  },
});

// Public patient auth routes
router.post("/register", otpRateLimiter, registerPatient);
router.post("/verify-email-otp", otpRateLimiter, verifyEmailOtp);
router.post("/resend-email-otp", otpRateLimiter, resendEmailOtp);
router.post("/login", loginPatient);

// Patient self-service routes
router.get("/profile", requireRole("patient"), getPatientProfile);
router.put("/profile", requireRole("patient"), updatePatientProfile);
router.post("/logout", requireRole("patient"), logoutPatient);

// Clinical & operational patient management routes
router.get("/", requireRole("staff", "admin", "doctor"), listPatients);
router.post("/staff-register", requireRole("staff", "admin"), registerPatientByStaff);
router.get("/:id", requireRole("staff", "admin", "doctor"), getPatientById);
router.put("/:id", requireRole("staff", "admin"), updatePatientByStaff);

module.exports = router;
