const express = require("express");
const requireRole = require("../middleware/authMiddleware");
const {
  listDoctors,
  getDoctorAvailability,
  createAppointment,
  listPatientAppointments,
  listDoctorAppointments,
  listAllAppointments,
  updateAppointmentStatus,
  updatePatientAppointment,
} = require("../controllers/appointmentController");

const router = express.Router();

router.get("/doctors", listDoctors);
router.get(
  "/availability",
  requireRole("patient", "staff", "admin", "doctor"),
  getDoctorAvailability
);
router.get("/", requireRole("staff", "admin"), listAllAppointments);
router.get("/mine", requireRole("patient"), listPatientAppointments);
router.post("/", requireRole("patient", "staff", "admin"), createAppointment);
router.patch("/:id", requireRole("patient"), updatePatientAppointment);
router.get("/doctor", requireRole("doctor"), listDoctorAppointments);
router.patch(
  "/:id/status",
  requireRole("doctor", "staff", "admin"),
  updateAppointmentStatus
);

module.exports = router;
