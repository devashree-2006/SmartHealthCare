const express = require("express");
const requireRole = require("../middleware/authMiddleware");
const {
  getInternalBedSummary,
  listHospitals,
  createHospital,
  updateHospital,
  toggleHospitalStatus,
  deleteHospital,
  upsertHospitalBedAvailability,
  smartBedSearch,
} = require("../controllers/hospitalController");

const router = express.Router();

// Internal CareSync bed availability summary across all roles
router.get(
  "/internal/beds",
  requireRole("patient", "doctor", "staff", "admin"),
  getInternalBedSummary
);

// Smart Bed Search (internal check -> external fallback sorted by distance)
router.get(
  "/availability/smart-search",
  requireRole("patient", "doctor", "staff", "admin"),
  smartBedSearch
);

// List registered network hospitals
router.get(
  "/",
  requireRole("patient", "doctor", "staff", "admin"),
  listHospitals
);

// Admin external hospital CRUD
router.post("/", requireRole("admin"), createHospital);
router.put("/:id", requireRole("admin"), updateHospital);
router.patch("/:id/status", requireRole("admin"), toggleHospitalStatus);
router.delete("/:id", requireRole("admin"), deleteHospital);

// Manual availability update (Admin & authorized Staff)
router.put(
  "/:id/availability",
  requireRole("admin", "staff"),
  upsertHospitalBedAvailability
);

module.exports = router;
