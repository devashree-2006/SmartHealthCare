const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const Admin = require("../models/Admin");
const logActivity = require("../utils/logActivity");
const { clearActiveAccountCache } = require("../middleware/authMiddleware");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const getActorLabel = (req) =>
  req.session?.user?.name || req.session?.user?.email || "Administrator";

const sanitizeAdmin = (admin) => ({
  id: admin._id,
  _id: admin._id,
  adminId: admin.adminId,
  name: admin.name,
  email: admin.email,
  department: admin.department || "Administration",
  phone: admin.phone || "",
  isActive: Boolean(admin.isActive),
  role: admin.role || "admin",
  createdAt: admin.createdAt,
  updatedAt: admin.updatedAt,
});

const generateAdminCode = async () => {
  for (let i = 0; i < 10; i += 1) {
    const suffix = Math.floor(100 + Math.random() * 900);
    const candidate = `ADM-${suffix}`;
    const exists = await Admin.exists({ adminId: candidate });
    if (!exists) return candidate;
  }
  return `ADM-${Date.now().toString(36).slice(-5).toUpperCase()}`;
};

// GET /api/admin/accounts
exports.listAdminAccounts = async (_req, res) => {
  try {
    const admins = await Admin.find()
      .select("-passwordHash")
      .sort({ createdAt: 1, adminId: 1 });
    res.json(admins.map(sanitizeAdmin));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// POST /api/admin/accounts
exports.createAdminAccount = async (req, res) => {
  try {
    const { adminId, name, email, password, department, phone, isActive } =
      req.body || {};

    if (!name?.trim() || !email?.trim() || !password) {
      return res.status(400).json({
        message: "Name, email, and initial password are required.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(normalizedEmail)) {
      return res.status(400).json({ message: "Please provide a valid email address." });
    }

    if (typeof password !== "string" || password.length < 8) {
      return res.status(400).json({
        message: "Admin password must be at least 8 characters long.",
      });
    }

    const normalizedCode = adminId?.trim()
      ? adminId.trim().toUpperCase()
      : await generateAdminCode();

    const duplicate = await Admin.findOne({
      $or: [{ email: normalizedEmail }, { adminId: normalizedCode }],
    });
    if (duplicate) {
      return res.status(409).json({
        message:
          duplicate.email === normalizedEmail
            ? "An Admin account with this email already exists."
            : "An Admin account with this Admin ID already exists.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const created = await Admin.create({
      adminId: normalizedCode,
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      department: department?.trim() || "Administration",
      phone: phone?.trim() || "",
      isActive: isActive !== undefined ? Boolean(isActive) : true,
    });

    await logActivity({
      action: "CREATE",
      module: "Admin Management",
      description: `Created Admin account ${created.adminId} (${created.email})`,
      recordId: created._id.toString(),
      performedBy: getActorLabel(req),
    });

    res.status(201).json({
      message: "Admin account created successfully.",
      account: sanitizeAdmin(created),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "Admin ID or email already exists." });
    }
    res.status(400).json({ message: error.message });
  }
};

// PUT /api/admin/accounts/:id
exports.updateAdminAccount = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid Admin account ID." });
    }

    const body = req.body || {};
    const updates = {};

    if (body.name !== undefined) {
      if (!String(body.name).trim()) {
        return res.status(400).json({ message: "Admin name cannot be empty." });
      }
      updates.name = String(body.name).trim();
    }

    if (body.email !== undefined) {
      const normalizedEmail = String(body.email).trim().toLowerCase();
      if (!EMAIL_REGEX.test(normalizedEmail)) {
        return res.status(400).json({ message: "Please provide a valid email address." });
      }
      const existingEmail = await Admin.exists({
        email: normalizedEmail,
        _id: { $ne: req.params.id },
      });
      if (existingEmail) {
        return res.status(409).json({
          message: "Another Admin account already uses this email address.",
        });
      }
      updates.email = normalizedEmail;
    }

    if (body.department !== undefined) {
      updates.department = String(body.department).trim() || "Administration";
    }

    if (body.phone !== undefined) {
      updates.phone = String(body.phone).trim();
    }

    if (!Object.keys(updates).length) {
      return res.status(400).json({ message: "No valid Admin fields provided." });
    }

    const updated = await Admin.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    }).select("-passwordHash");

    if (!updated) {
      return res.status(404).json({ message: "Admin account not found." });
    }

    if (req.session?.user?.id === updated._id.toString()) {
      req.session.user.name = updated.name;
      req.session.user.email = updated.email;
    }

    await logActivity({
      action: "UPDATE",
      module: "Admin Management",
      description: `Updated Admin account ${updated.adminId}`,
      recordId: updated._id.toString(),
      performedBy: getActorLabel(req),
    });

    res.json({
      message: "Admin account updated successfully.",
      account: sanitizeAdmin(updated),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "Admin email already exists." });
    }
    res.status(400).json({ message: error.message });
  }
};

// PATCH /api/admin/accounts/:id/status
exports.updateAdminAccountStatus = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid Admin account ID." });
    }

    const admin = await Admin.findById(req.params.id).select("-passwordHash");
    if (!admin) {
      return res.status(404).json({ message: "Admin account not found." });
    }

    const nextActive =
      typeof req.body?.isActive === "boolean"
        ? req.body.isActive
        : !admin.isActive;

    if (!nextActive && req.session?.user?.id === admin._id.toString()) {
      return res.status(400).json({
        message: "You cannot deactivate your own active Admin account.",
      });
    }

    if (!nextActive) {
      const otherActiveCount = await Admin.countDocuments({
        isActive: true,
        _id: { $ne: admin._id },
      });
      if (otherActiveCount === 0) {
        return res.status(409).json({
          message: "At least one active Admin account must remain in the system.",
        });
      }
    }

    admin.isActive = nextActive;
    await admin.save();
    clearActiveAccountCache("admin", admin._id);

    await logActivity({
      action: "UPDATE",
      module: "Admin Management",
      description: `${nextActive ? "Activated" : "Deactivated"} Admin account ${admin.adminId}`,
      recordId: admin._id.toString(),
      performedBy: getActorLabel(req),
    });

    res.json({
      message: `Admin account ${nextActive ? "activated" : "deactivated"} successfully.`,
      account: sanitizeAdmin(admin),
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// PATCH /api/admin/accounts/:id/password
exports.resetAdminPassword = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid Admin account ID." });
    }

    const { password } = req.body || {};
    if (typeof password !== "string" || password.length < 8) {
      return res.status(400).json({
        message: "New password must be at least 8 characters long.",
      });
    }

    const admin = await Admin.findById(req.params.id).select("-passwordHash");
    if (!admin) {
      return res.status(404).json({ message: "Admin account not found." });
    }

    admin.passwordHash = await bcrypt.hash(password, 12);
    await admin.save();

    await logActivity({
      action: "UPDATE",
      module: "Admin Management",
      description: `Reset password for Admin account ${admin.adminId}`,
      recordId: admin._id.toString(),
      performedBy: getActorLabel(req),
    });

    res.json({
      message: `Password updated for Admin account ${admin.adminId}.`,
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};
