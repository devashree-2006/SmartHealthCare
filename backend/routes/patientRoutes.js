const express = require("express");
const router = express.Router();

const {
  registerPatient,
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

// Public patient auth routes
router.post("/register", registerPatient);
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
