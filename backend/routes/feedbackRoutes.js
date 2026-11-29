const express = require("express");
const requireRole = require("../middleware/authMiddleware");
const {
  listFeedback,
  createFeedback,
  reviewFeedback,
} = require("../controllers/engagementController");

const router = express.Router();

router.get(
  "/",
  requireRole("patient", "staff", "admin"),
  listFeedback
);
router.post("/", requireRole("patient"), createFeedback);
router.patch("/:id", requireRole("admin", "staff"), reviewFeedback);

module.exports = router;
