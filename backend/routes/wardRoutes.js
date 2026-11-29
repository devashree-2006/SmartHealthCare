const express = require("express");
const requireRole = require("../middleware/authMiddleware");
const {
  listWards,
  createWard,
  updateWard,
  deleteWard,
} = require("../controllers/departmentWardController");

const router = express.Router();

router.get(
  "/",
  requireRole("patient", "doctor", "staff", "admin"),
  listWards
);
router.post("/", requireRole("admin"), createWard);
router.put("/:id", requireRole("admin"), updateWard);
router.delete("/:id", requireRole("admin"), deleteWard);

module.exports = router;
