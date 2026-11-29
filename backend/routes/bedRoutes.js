const express = require("express");
const router = express.Router();
const requireRole = require("../middleware/authMiddleware");

const {
  getBeds,
  addBed,
  updateBed,
  deleteBed,
} = require("../controllers/bedController");

// View internal beds (Admin, Staff, Doctor)
router.get("/", requireRole("admin", "staff", "doctor"), getBeds);

// Create/Delete physical beds (Admin only)
router.post("/", requireRole("admin"), addBed);
router.delete("/:id", requireRole("admin"), deleteBed);

// Update bed details / status (Admin & Staff)
router.put("/:id", requireRole("admin", "staff"), updateBed);
router.patch("/:id/status", requireRole("admin", "staff"), updateBed);

module.exports = router;
