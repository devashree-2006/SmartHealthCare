const express = require("express");
const {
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
router.post("/register", (_req, res) =>
  res.status(403).json({
    message:
      "Public doctor self-registration is disabled. Doctor accounts must be created by a CareSync Administrator.",
  })
);
router.post("/login", loginDoctor);
router.get("/profile", requireRole("doctor"), getDoctorProfile);
router.put("/profile", requireRole("doctor"), updateDoctorProfile);
router.get("/patients", requireRole("doctor"), listDoctorPatients);

module.exports = router;
