const express = require("express");
const router = express.Router();
const requireRole = require("../middleware/authMiddleware");

router.use(requireRole("admin"));

const {
  getDashboardStats,
  getBottleneckAlerts,
} = require("../controllers/adminController");

const {
  listAdminAccounts,
  createAdminAccount,
  updateAdminAccount,
  updateAdminAccountStatus,
  resetAdminPassword,
} = require("../controllers/adminAccountController");

const {
  listDoctorsAuthenticated,
  createDoctorByAdmin,
  updateDoctorByAdmin,
  updateDoctorStatusByAdmin,
} = require("../controllers/doctorController");

const {
  createManualAlert,
  deleteManualAlert,
} = require("../controllers/manualAlertController");

// Admin Dashboard Statistics
router.get("/stats", getDashboardStats);

// Admin Bottleneck Alerts
router.get("/alerts", getBottleneckAlerts);
router.post("/alerts", createManualAlert);
router.delete("/alerts/manual/:id", deleteManualAlert);

// Admin Account Management (Admin-only, no public registration)
router.get("/accounts", listAdminAccounts);
router.post("/accounts", createAdminAccount);
router.put("/accounts/:id", updateAdminAccount);
router.patch("/accounts/:id/status", updateAdminAccountStatus);
router.patch("/accounts/:id/password", resetAdminPassword);

// Admin Doctor Management
router.get("/doctors", listDoctorsAuthenticated);
router.post("/doctors", createDoctorByAdmin);
router.put("/doctors/:id", updateDoctorByAdmin);
router.patch("/doctors/:id/status", updateDoctorStatusByAdmin);

module.exports = router;
