const express = require("express");
const {
  registerDoctor,
  loginDoctor,
  getDoctorProfile,
  updateDoctorProfile,
  listDoctors,
  listDoctorsAuthenticated,
  listDoctorPatients,
} = require("../controllers/doctorController");
const requireRole = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/", listDoctors);
router.get(
  "/directory",
  requireRole("doctor", "staff", "admin"),
  listDoctorsAuthenticated
);
router.post("/register", registerDoctor);
router.post("/login", loginDoctor);
router.get("/profile", requireRole("doctor"), getDoctorProfile);
router.put("/profile", requireRole("doctor"), updateDoctorProfile);
router.get("/patients", requireRole("doctor"), listDoctorPatients);

module.exports = router;
