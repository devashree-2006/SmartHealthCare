const express = require("express");
const requireRole = require("../middleware/authMiddleware");
const {
  listDepartments,
  createDepartment,
  updateDepartment,
  deleteDepartment,
} = require("../controllers/departmentWardController");

const router = express.Router();

router.get(
  "/",
  requireRole("patient", "doctor", "staff", "admin"),
  listDepartments
);
router.post("/", requireRole("admin"), createDepartment);
router.put("/:id", requireRole("admin"), updateDepartment);
router.delete("/:id", requireRole("admin"), deleteDepartment);

module.exports = router;
