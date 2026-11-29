const express = require("express");
const bcrypt = require("bcryptjs");
const Admin = require("../models/Admin");
const Doctor = require("../models/Doctor");
const Patient = require("../models/Patient");
const Staff = require("../models/Staff");
const { clearActiveAccountCache } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/me", async (req, res) => {
  try {
    const sessionUser = req.session?.user;
    if (!sessionUser) return res.status(401).json({ message: "Not logged in." });

    if (sessionUser.role === "admin") {
      if (sessionUser.id === "configured-admin") {
        return res.json({
          id: sessionUser.id,
          email: sessionUser.email,
          name: "Administrator",
          role: "admin",
        });
      }
      const admin = await Admin.findById(sessionUser.id).select("-passwordHash");
      if (!admin || !admin.isActive) {
        return res.status(401).json({ message: "Admin account not found or inactive." });
      }
      return res.json({
        ...admin.toObject(),
        id: admin._id,
        role: "admin",
      });
    }

    const Model =
      sessionUser.role === "doctor"
        ? Doctor
        : sessionUser.role === "patient"
        ? Patient
        : sessionUser.role === "staff"
        ? Staff
        : null;

    if (!Model) return res.status(401).json({ message: "Invalid session." });

    const user = await Model.findById(sessionUser.id).select(
      "-password -passwordHash"
    );
    if (!user) return res.status(401).json({ message: "Account not found." });
    if (sessionUser.role === "doctor" && user.isActive === false) {
      res.clearCookie("caresync.sid");
      return req.session.destroy(() => {
        res.status(401).json({ message: "Doctor account is inactive." });
      });
    }

    if (sessionUser.role === "staff") {
      return res.json({
        ...user.toObject(),
        id: user._id,
        staffRole: user.role,
        role: "staff",
      });
    }

    res.json({ ...user.toObject(), id: user._id, role: sessionUser.role });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.post("/staff-login", async (req, res) => {
  try {
    const { staffId, password } = req.body || {};
    if (!staffId || !password) {
      return res.status(400).json({ message: "Staff ID and password are required." });
    }

    const staff = await Staff.findOne({ staffId: staffId.trim() }).select(
      "+passwordHash"
    );
    if (!staff?.passwordHash || !(await bcrypt.compare(password, staff.passwordHash))) {
      return res.status(401).json({ message: "Invalid staff ID or password." });
    }

    req.session.regenerate((error) => {
      if (error) return res.status(500).json({ message: "Unable to start staff session." });
      req.session.user = { id: staff._id.toString(), role: "staff" };
      req.session.save((saveError) => {
        if (saveError) return res.status(500).json({ message: "Unable to save staff session." });
        res.json({
          id: staff._id,
          staffId: staff.staffId,
          name: staff.name,
          staffRole: staff.role,
          department: staff.department,
          shift: staff.shift,
          status: staff.status,
          role: "staff",
        });
      });
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.post("/admin-login", async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const normalizedEmail = email?.trim().toLowerCase();

    if (!normalizedEmail || !password) {
      return res.status(400).json({ message: "Email and password are required." });
    }

    // Check database-backed Admin accounts first
    const dbAdmin = await Admin.findOne({
      email: normalizedEmail,
      isActive: true,
    }).select("+passwordHash");

    if (dbAdmin) {
      const matches = await bcrypt.compare(password, dbAdmin.passwordHash);
      if (!matches) {
        return res.status(401).json({ message: "Invalid email or password." });
      }
      clearActiveAccountCache("admin", dbAdmin._id);
      return req.session.regenerate((error) => {
        if (error) return res.status(500).json({ message: "Unable to start admin session." });
        req.session.user = {
          id: dbAdmin._id.toString(),
          email: dbAdmin.email,
          name: dbAdmin.name,
          role: "admin",
        };
        req.session.save((saveError) => {
          if (saveError) return res.status(500).json({ message: "Unable to save admin session." });
          res.json({
            id: dbAdmin._id,
            adminId: dbAdmin.adminId,
            name: dbAdmin.name,
            email: dbAdmin.email,
            department: dbAdmin.department,
            role: "admin",
          });
        });
      });
    }

    // Preserve environment-configured Admin fallback
    const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const envHash = process.env.ADMIN_PASSWORD_HASH;
    if (!envEmail || !envHash) {
      const anyDbAdmin = await Admin.exists({ isActive: true });
      if (anyDbAdmin) {
        return res.status(401).json({ message: "Invalid email or password." });
      }
      return res.status(503).json({ message: "Admin sign-in is not configured." });
    }

    if (
      normalizedEmail !== envEmail ||
      !(await bcrypt.compare(password, envHash))
    ) {
      return res.status(401).json({ message: "Invalid email or password." });
    }

    req.session.regenerate((error) => {
      if (error) return res.status(500).json({ message: "Unable to start admin session." });
      req.session.user = {
        id: "configured-admin",
        email: envEmail,
        name: "Administrator",
        role: "admin",
      };
      req.session.save((saveError) => {
        if (saveError) return res.status(500).json({ message: "Unable to save admin session." });
        res.json({
          id: "configured-admin",
          email: envEmail,
          name: "Administrator",
          role: "admin",
        });
      });
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.post("/logout", (req, res) => {
  req.session.destroy((error) => {
    if (error) return res.status(500).json({ message: "Logout failed." });
    res.clearCookie("caresync.sid");
    res.json({ message: "Logout successful." });
  });
});

module.exports = router;
