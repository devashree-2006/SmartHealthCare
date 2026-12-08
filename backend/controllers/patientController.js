const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const mongoose = require("mongoose");
const Patient = require("../models/Patient");
const EmailOtp = require("../models/EmailOtp");
const logActivity = require("../utils/logActivity");
const {
  EmailServiceError,
  sendRegistrationOtpEmail,
} = require("../services/emailService");

const STRICT_EMAIL_REGEX =
  /^(?!.*\.\.)[a-zA-Z0-9._%+-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*\.[A-Za-z]{2,}$/;
const OTP_EXPIRY_MINUTES = 5;
const OTP_EXPIRY_MS = OTP_EXPIRY_MINUTES * 60 * 1000;
const OTP_RESEND_WINDOW_MS = 15 * 60 * 1000;
const OTP_MAX_SENDS_PER_WINDOW = 5;
const OTP_MAX_ATTEMPTS = 5;

const getOtpResendCooldownMs = () =>
  Math.max(0, Number(process.env.OTP_RESEND_COOLDOWN_SECONDS ?? 30)) * 1000;

const isValidEmailFormat = (email) =>
  typeof email === "string" &&
  email.trim().length <= 254 &&
  STRICT_EMAIL_REGEX.test(email.trim());

const hashOtp = (email, otp) => {
  const secret =
    process.env.OTP_SECRET || process.env.SESSION_SECRET || "caresync-otp-secret";
  return crypto
    .createHmac("sha256", secret)
    .update(`${email.toLowerCase().trim()}:${String(otp).trim()}`)
    .digest("hex");
};

const verifyOtpHash = (email, otp, expectedHex) => {
  const actualHex = hashOtp(email, otp);
  const a = Buffer.from(actualHex, "hex");
  const b = Buffer.from(String(expectedHex || ""), "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

const generateNumericOtp = () => String(crypto.randomInt(100000, 1000000));

function createPatientSession(req, res, patient, statusCode, message) {
  req.session.regenerate((regenError) => {
    if (regenError) {
      return res.status(500).json({ message: "Unable to start session" });
    }
    req.session.user = {
      id: patient._id.toString(),
      role: patient.role,
    };

    req.session.save((error) => {
      if (error) {
        console.error("Patient session error:", error);
        return res.status(500).json({ message: "Unable to save session" });
      }

      res.status(statusCode).json({
        message,
        patient: safePatientPayload(patient),
      });
    });
  });
}

const getActorLabel = (req) => {
  const user = req.session?.user;
  if (!user) return "System";
  return user.name || user.email || (user.role === "staff" ? "Hospital Staff" : "Administrator");
};

const safePatientPayload = (patient) => ({
  id: patient._id,
  _id: patient._id,
  patientCode: patient.patientCode || "",
  fullName: patient.fullName,
  email: patient.email,
  phone: patient.phone || "",
  age: patient.age,
  dateOfBirth: patient.dateOfBirth || "",
  gender: patient.gender || "",
  address: patient.address || "",
  bloodGroup: patient.bloodGroup || "",
  medicalHistory: patient.medicalHistory || "",
  emergencyContact: patient.emergencyContact || {
    name: "",
    phone: "",
    relationship: "",
  },
  role: patient.role,
  isEmailVerified: patient.isEmailVerified !== false,
  emailVerifiedAt: patient.emailVerifiedAt || null,
  createdAt: patient.createdAt,
  updatedAt: patient.updatedAt,
});

// REGISTER PATIENT (Self-registration with mandatory Email OTP verification)
exports.registerPatient = async (req, res) => {
  let createdPatientId = null;
  let normalizedEmail = "";
  try {
    const {
      fullName,
      email,
      password,
      phone,
      age,
      dateOfBirth,
      gender,
      address,
      bloodGroup,
      emergencyContact,
    } = req.body || {};

    if (!fullName?.trim() || !email?.trim() || !password) {
      return res.status(400).json({
        message: "Full name, email and password are required",
      });
    }

    normalizedEmail = email.toLowerCase().trim();
    if (!isValidEmailFormat(normalizedEmail)) {
      return res.status(400).json({
        message: "Please enter a valid email address",
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        message: "Password must contain at least 6 characters",
      });
    }

    const existingPatient = await Patient.findOne({ email: normalizedEmail });

    if (existingPatient) {
      return res.status(409).json({
        message:
          existingPatient.isEmailVerified === false
            ? "This email is already registered and awaiting email verification."
            : "Email is already registered",
        requiresEmailVerification: existingPatient.isEmailVerified === false,
        email: existingPatient.email,
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const patient = await Patient.create({
      fullName: fullName.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      phone: phone?.trim() || "",
      age,
      dateOfBirth: dateOfBirth?.trim() || "",
      gender: gender || "",
      address: address?.trim() || "",
      bloodGroup: bloodGroup?.trim() || "",
      isEmailVerified: false,
      emailVerifiedAt: null,
      emergencyContact:
        emergencyContact && typeof emergencyContact === "object"
          ? {
              name: String(emergencyContact.name || "").trim(),
              phone: String(emergencyContact.phone || "").trim(),
              relationship: String(emergencyContact.relationship || "").trim(),
            }
          : undefined,
    });
    createdPatientId = patient._id;

    const otp = generateNumericOtp();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MS);

    await EmailOtp.findOneAndUpdate(
      { email: normalizedEmail, purpose: "patient_registration" },
      {
        $set: {
          otpHash: hashOtp(normalizedEmail, otp),
          expiresAt,
          attempts: 0,
          maxAttempts: OTP_MAX_ATTEMPTS,
          lastSentAt: now,
          resendWindowStart: now,
          sendCountInWindow: 1,
        },
      },
      { upsert: true, returnDocument: "after" }
    );

    await sendRegistrationOtpEmail({
      to: normalizedEmail,
      fullName: patient.fullName,
      otp,
      expiryMinutes: OTP_EXPIRY_MINUTES,
    });

    return res.status(201).json({
      message: "Verification OTP sent to your email address. Please verify within 5 minutes.",
      requiresEmailVerification: true,
      email: normalizedEmail,
      expiresInSeconds: OTP_EXPIRY_MINUTES * 60,
      resendCooldownSeconds: Math.ceil(getOtpResendCooldownMs() / 1000),
    });
  } catch (error) {
    if (createdPatientId) {
      await Promise.all([
        Patient.deleteOne({ _id: createdPatientId }).catch(() => {}),
        EmailOtp.deleteOne({
          email: normalizedEmail,
          purpose: "patient_registration",
        }).catch(() => {}),
      ]);
    }
    if (error instanceof EmailServiceError) {
      console.warn("Registration email failed:", {
        code: error.code,
        statusCode: error.statusCode,
        emailDomain: normalizedEmail.split("@")[1] || "unknown",
      });
      return res.status(error.statusCode).json({
        message: error.message,
        code: error.code,
      });
    }
    if (error.name === "ValidationError" || error.name === "CastError") {
      return res.status(400).json({ message: error.message });
    }
    if (error.code === 11000) {
      return res.status(409).json({ message: "Email is already registered" });
    }
    console.error("Patient registration error:", error.message);
    return res.status(500).json({
      message: "Patient registration failed",
    });
  }
};

// VERIFY REGISTRATION EMAIL OTP
exports.verifyEmailOtp = async (req, res) => {
  try {
    const { email, otp } = req.body || {};
    const normalizedEmail = String(email || "").toLowerCase().trim();
    const cleanOtp = String(otp || "").trim();

    if (!isValidEmailFormat(normalizedEmail) || !/^\d{6}$/.test(cleanOtp)) {
      return res.status(400).json({
        message: "Valid email address and 6-digit OTP code are required.",
      });
    }

    const patient = await Patient.findOne({ email: normalizedEmail });
    if (!patient) {
      return res.status(404).json({ message: "Account not found for this email." });
    }
    if (patient.isEmailVerified !== false) {
      return res.status(400).json({
        message: "This email address is already verified. Please sign in.",
      });
    }

    const otpRecord = await EmailOtp.findOne({
      email: normalizedEmail,
      purpose: "patient_registration",
    });
    if (!otpRecord) {
      return res.status(400).json({
        message: "No active verification code found. Please request a new OTP.",
        code: "OTP_NOT_FOUND",
      });
    }

    if (otpRecord.expiresAt <= new Date()) {
      return res.status(400).json({
        message: "Verification OTP has expired. Please request a new code.",
        code: "OTP_EXPIRED",
      });
    }

    const maxAttempts = otpRecord.maxAttempts || OTP_MAX_ATTEMPTS;
    if (otpRecord.attempts >= maxAttempts) {
      return res.status(429).json({
        message: "Too many incorrect OTP attempts. Please request a new verification code.",
        code: "OTP_ATTEMPTS_EXCEEDED",
      });
    }

    const matched = verifyOtpHash(normalizedEmail, cleanOtp, otpRecord.otpHash);
    if (!matched) {
      otpRecord.attempts += 1;
      await otpRecord.save();
      const remaining = Math.max(0, maxAttempts - otpRecord.attempts);
      return res.status(400).json({
        message:
          remaining > 0
            ? `Incorrect verification code. ${remaining} ${
                remaining === 1 ? "attempt" : "attempts"
              } remaining.`
            : "Maximum verification attempts reached. Please request a new OTP.",
        code: "OTP_INVALID",
        attemptsRemaining: remaining,
      });
    }

    patient.isEmailVerified = true;
    patient.emailVerifiedAt = new Date();
    await Promise.all([
      patient.save(),
      EmailOtp.deleteOne({ _id: otpRecord._id }),
    ]);

    return createPatientSession(
      req,
      res,
      patient,
      200,
      "Email verified and account activated successfully."
    );
  } catch (error) {
    console.error("Verify email OTP error:", error.message);
    return res.status(500).json({ message: "Unable to verify email OTP." });
  }
};

// RESEND REGISTRATION EMAIL OTP
exports.resendEmailOtp = async (req, res) => {
  try {
    const { email } = req.body || {};
    const normalizedEmail = String(email || "").toLowerCase().trim();

    if (!isValidEmailFormat(normalizedEmail)) {
      return res.status(400).json({ message: "Please enter a valid email address." });
    }

    const patient = await Patient.findOne({ email: normalizedEmail });
    if (!patient) {
      return res.status(404).json({ message: "Account not found for this email." });
    }
    if (patient.isEmailVerified !== false) {
      return res.status(400).json({
        message: "This email address is already verified. Please sign in.",
      });
    }

    const now = new Date();
    const existing = await EmailOtp.findOne({
      email: normalizedEmail,
      purpose: "patient_registration",
    });

    const cooldownMs = getOtpResendCooldownMs();
    if (existing?.lastSentAt && cooldownMs > 0) {
      const elapsed = now.getTime() - new Date(existing.lastSentAt).getTime();
      if (elapsed < cooldownMs) {
        const waitSec = Math.ceil((cooldownMs - elapsed) / 1000);
        return res.status(429).json({
          message: `Please wait ${waitSec} seconds before requesting another OTP.`,
          code: "OTP_COOLDOWN",
          retryAfterSeconds: waitSec,
        });
      }
    }

    let sendCount = 1;
    let windowStart = now;
    if (
      existing?.resendWindowStart &&
      now.getTime() - new Date(existing.resendWindowStart).getTime() <
        OTP_RESEND_WINDOW_MS
    ) {
      if ((existing.sendCountInWindow || 0) >= OTP_MAX_SENDS_PER_WINDOW) {
        return res.status(429).json({
          message: "OTP resend limit reached for this email. Please try again in 15 minutes.",
          code: "OTP_RESEND_LIMIT",
        });
      }
      sendCount = (existing.sendCountInWindow || 0) + 1;
      windowStart = existing.resendWindowStart;
    }

    const otp = generateNumericOtp();
    const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MS);

    await EmailOtp.findOneAndUpdate(
      { email: normalizedEmail, purpose: "patient_registration" },
      {
        $set: {
          otpHash: hashOtp(normalizedEmail, otp),
          expiresAt,
          attempts: 0,
          maxAttempts: OTP_MAX_ATTEMPTS,
          lastSentAt: now,
          resendWindowStart: windowStart,
          sendCountInWindow: sendCount,
        },
      },
      { upsert: true, returnDocument: "after" }
    );

    await sendRegistrationOtpEmail({
      to: normalizedEmail,
      fullName: patient.fullName,
      otp,
      expiryMinutes: OTP_EXPIRY_MINUTES,
    });

    return res.json({
      message: "A new verification code has been sent to your email address.",
      email: normalizedEmail,
      expiresInSeconds: OTP_EXPIRY_MINUTES * 60,
      resendCooldownSeconds: Math.ceil(cooldownMs / 1000),
    });
  } catch (error) {
    if (error instanceof EmailServiceError) {
      console.warn("OTP resend email failed:", {
        code: error.code,
        statusCode: error.statusCode,
        emailDomain: String(req.body?.email || "").split("@")[1] || "unknown",
      });
      return res.status(error.statusCode).json({
        message: error.message,
        code: error.code,
      });
    }
    console.error("Resend email OTP error:", error.message);
    return res.status(500).json({ message: "Unable to resend verification OTP." });
  }
};

// STAFF / ADMIN PATIENT REGISTRATION
exports.registerPatientByStaff = async (req, res) => {
  try {
    const {
      patientCode,
      fullName,
      email,
      password,
      phone,
      age,
      dateOfBirth,
      gender,
      address,
      bloodGroup,
      medicalHistory,
      emergencyContact,
    } = req.body || {};

    if (!fullName?.trim() || !email?.trim() || !password) {
      return res.status(400).json({
        message: "Full name, email and initial password are required.",
      });
    }
    if (password.length < 8) {
      return res.status(400).json({
        message: "Staff-registered patient passwords must be at least 8 characters.",
      });
    }

    const normalizedEmail = email.toLowerCase().trim();
    if (await Patient.exists({ email: normalizedEmail })) {
      return res.status(409).json({ message: "Email is already registered." });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const patient = await Patient.create({
      patientCode: patientCode?.trim() ? patientCode.trim().toUpperCase() : undefined,
      fullName: fullName.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      phone: phone?.trim() || "",
      age,
      dateOfBirth: dateOfBirth?.trim() || "",
      gender: gender || "",
      address: address?.trim() || "",
      bloodGroup: bloodGroup?.trim() || "",
      medicalHistory: medicalHistory || "",
      isEmailVerified: true,
      emailVerifiedAt: new Date(),
      emergencyContact:
        emergencyContact && typeof emergencyContact === "object"
          ? {
              name: String(emergencyContact.name || "").trim(),
              phone: String(emergencyContact.phone || "").trim(),
              relationship: String(emergencyContact.relationship || "").trim(),
            }
          : undefined,
    });

    await logActivity({
      action: "CREATE",
      module: "Patient Management",
      description: `Registered patient ${patient.fullName}`,
      recordId: patient._id.toString(),
      performedBy: getActorLabel(req),
    });

    res.status(201).json({
      message: "Patient registered successfully.",
      patient: safePatientPayload(patient),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "Patient email or code already exists." });
    }
    res.status(400).json({ message: error.message });
  }
};

// LIST PATIENTS (Staff, Admin, Doctor)
exports.listPatients = async (req, res) => {
  try {
    const search = req.query.search?.trim();
    const filter = search
      ? {
          $or: [
            { fullName: { $regex: search, $options: "i" } },
            { email: { $regex: search, $options: "i" } },
            { patientCode: { $regex: search, $options: "i" } },
            { phone: { $regex: search, $options: "i" } },
          ],
        }
      : {};

    const patients = await Patient.find(filter)
      .select("-password")
      .sort({ createdAt: -1 });

    res.json(patients.map(safePatientPayload));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET PATIENT BY ID (Staff, Admin, Doctor)
exports.getPatientById = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid patient ID." });
    }
    const patient = await Patient.findById(req.params.id).select("-password");
    if (!patient) return res.status(404).json({ message: "Patient not found." });
    res.json(safePatientPayload(patient));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// UPDATE PATIENT BY STAFF / ADMIN
exports.updatePatientByStaff = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid patient ID." });
    }

    const allowedFields = [
      "fullName",
      "phone",
      "age",
      "dateOfBirth",
      "gender",
      "address",
      "bloodGroup",
      "medicalHistory",
      "emergencyContact",
    ];
    const updates = {};
    allowedFields.forEach((field) => {
      if (req.body?.[field] !== undefined) {
        updates[field] = req.body[field];
      }
    });

    const patient = await Patient.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    }).select("-password");

    if (!patient) return res.status(404).json({ message: "Patient not found." });

    await logActivity({
      action: "UPDATE",
      module: "Patient Management",
      description: `Updated patient record for ${patient.fullName}`,
      recordId: patient._id.toString(),
      performedBy: getActorLabel(req),
    });

    res.json({
      message: "Patient updated successfully.",
      patient: safePatientPayload(patient),
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// PATIENT LOGIN
exports.loginPatient = async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (!email || !password) {
      return res.status(400).json({
        message: "Email and password are required",
      });
    }

    const patient = await Patient.findOne({
      email: email.toLowerCase().trim(),
    }).select("+password");

    if (!patient) {
      return res.status(401).json({
        message: "Invalid email or password",
      });
    }

    const isMatch = await bcrypt.compare(password, patient.password);

    if (!isMatch) {
      return res.status(401).json({
        message: "Invalid email or password",
      });
    }

    if (patient.isEmailVerified === false) {
      return res.status(403).json({
        message:
          "Please verify your email address with the 6-digit OTP sent to your inbox before signing in.",
        code: "EMAIL_NOT_VERIFIED",
        requiresEmailVerification: true,
        email: patient.email,
      });
    }

    return createPatientSession(req, res, patient, 200, "Login successful");
  } catch (error) {
    console.error("Patient login error:", error.message);
    res.status(500).json({
      message: "Patient login failed",
    });
  }
};

// GET PATIENT PROFILE
exports.getPatientProfile = async (req, res) => {
  try {
    const patient = await Patient.findById(req.session.user.id).select(
      "-password"
    );

    if (!patient) {
      return res.status(404).json({
        message: "Patient not found",
      });
    }

    res.json(safePatientPayload(patient));
  } catch (error) {
    console.error("Get profile error:", error.message);
    res.status(500).json({
      message: "Unable to retrieve patient profile",
    });
  }
};

// UPDATE PATIENT PROFILE
exports.updatePatientProfile = async (req, res) => {
  try {
    const allowedFields = [
      "fullName",
      "phone",
      "age",
      "dateOfBirth",
      "gender",
      "address",
      "bloodGroup",
      "medicalHistory",
      "emergencyContact",
    ];

    const updates = {};

    allowedFields.forEach((field) => {
      if (req.body?.[field] !== undefined) {
        updates[field] = req.body[field];
      }
    });

    const patient = await Patient.findByIdAndUpdate(
      req.session.user.id,
      updates,
      {
        new: true,
        runValidators: true,
      }
    ).select("-password");

    if (!patient) {
      return res.status(404).json({
        message: "Patient not found",
      });
    }

    res.json({
      message: "Profile updated successfully",
      patient: safePatientPayload(patient),
    });
  } catch (error) {
    console.error("Update profile error:", error.message);
    res.status(400).json({
      message: error.message || "Unable to update patient profile",
    });
  }
};

// PATIENT LOGOUT
exports.logoutPatient = (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      return res.status(500).json({
        message: "Logout failed",
      });
    }

    res.clearCookie("caresync.sid");

    res.json({
      message: "Logout successful",
    });
  });
};
