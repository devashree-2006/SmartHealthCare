const mongoose = require("mongoose");
const Admin = require("../models/Admin");
const Doctor = require("../models/Doctor");

// Short-TTL cache reduces repeated _id lookups during parallel dashboard loads
// while explicit invalidation ensures immediate rejection on deactivation.
const ACTIVE_CACHE_TTL_MS = 15 * 1000;
const activeStatusCache = new Map();

const cacheKey = (role, id) => `${role}:${String(id)}`;

const clearActiveAccountCache = (role, id) => {
  if (!role || !id) return;
  activeStatusCache.delete(cacheKey(role, id));
};

const isAccountActive = async (role, id) => {
  if (role === "admin" && id === "configured-admin") return true;
  if (role !== "admin" && role !== "doctor") return true;
  if (!mongoose.isValidObjectId(id)) return false;

  const key = cacheKey(role, id);
  const cached = activeStatusCache.get(key);
  const now = Date.now();
  if (cached && cached.expiresAt > now) {
    return cached.active;
  }

  const Model = role === "admin" ? Admin : Doctor;
  const active = Boolean(await Model.exists({ _id: id, isActive: true }));
  activeStatusCache.set(key, { active, expiresAt: now + ACTIVE_CACHE_TTL_MS });
  return active;
};

const invalidateSessionAndRespond = (req, res, message) => {
  res.clearCookie("caresync.sid");
  if (req.session && typeof req.session.destroy === "function") {
    return req.session.destroy(() => {
      res.status(401).json({ message });
    });
  }
  return res.status(401).json({ message });
};

const requireRole =
  (...roles) =>
  async (req, res, next) => {
    try {
      const user = req.session?.user;
      if (!user) return res.status(401).json({ message: "Please log in first." });
      if (roles.length && !roles.includes(user.role)) {
        return res.status(403).json({ message: "Access denied." });
      }

      if (user.role === "admin" || user.role === "doctor") {
        const active = await isAccountActive(user.role, user.id);
        if (!active) {
          return invalidateSessionAndRespond(
            req,
            res,
            "Your account is inactive or no longer authorized. Please sign in again."
          );
        }
      }

      return next();
    } catch (error) {
      return next(error);
    }
  };

module.exports = requireRole;
module.exports.clearActiveAccountCache = clearActiveAccountCache;
