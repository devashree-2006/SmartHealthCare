const express = require("express");
const requireRole = require("../middleware/authMiddleware");
const {
  generateHandoverDraft,
  generateAdminOperationalInsights,
  getBedOccupancyForecast,
  getWaitTimeEstimate,
} = require("../controllers/aiController");

const router = express.Router();

// Feature 1: AI-Assisted Patient Handover (Doctor, Staff, Admin)
router.post(
  "/handover-draft",
  requireRole("doctor", "staff", "admin"),
  generateHandoverDraft
);

// Feature 2: AI Admin Operational Insights (Admin only)
router.post(
  "/admin-insights",
  requireRole("admin"),
  generateAdminOperationalInsights
);

// Feature 3: Transparent Bed Occupancy Forecast (Admin & Staff)
router.get(
  "/bed-forecast",
  requireRole("admin", "staff"),
  getBedOccupancyForecast
);

// Feature 4: Consultation Queue & Wait-Time Estimation (Admin, Doctor, Staff)
router.get(
  "/wait-time-estimate",
  requireRole("admin", "doctor", "staff"),
  getWaitTimeEstimate
);

module.exports = router;
