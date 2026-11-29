const express = require("express");
const requireRole = require("../middleware/authMiddleware");
const {
  listNotifications,
  createNotification,
  markNotificationRead,
} = require("../controllers/engagementController");

const router = express.Router();

router.get(
  "/",
  requireRole("patient", "doctor", "staff", "admin"),
  listNotifications
);
router.post("/", requireRole("admin", "staff"), createNotification);
router.patch(
  "/:id/read",
  requireRole("patient", "doctor", "staff", "admin"),
  markNotificationRead
);

module.exports = router;
