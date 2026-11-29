const express = require("express");
const requireRole = require("../middleware/authMiddleware");
const {
  listEmergencyAlerts,
  createEmergencyAlert,
  updateEmergencyAlertStatus,
} = require("../controllers/engagementController");

const router = express.Router();

router.get(
  "/",
  requireRole("patient", "doctor", "staff", "admin"),
  listEmergencyAlerts
);
router.post("/", requireRole("patient"), createEmergencyAlert);
router.patch(
  "/:id/status",
  requireRole("staff", "admin", "doctor"),
  updateEmergencyAlertStatus
);

module.exports = router;
