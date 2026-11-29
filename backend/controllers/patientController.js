const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const Patient = require("../models/Patient");
const logActivity = require("../utils/logActivity");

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
  createdAt: patient.createdAt,
  updatedAt: patient.updatedAt,
});

// REGISTER PATIENT (Self-registration)
exports.registerPatient = async (req, res) => {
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

    if (password.length < 6) {
      return res.status(400).json({
        message: "Password must contain at least 6 characters",
      });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const existingPatient = await Patient.findOne({ email: normalizedEmail });

    if (existingPatient) {
      return res.status(409).json({
        message: "Email is already registered",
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
      emergencyContact:
        emergencyContact && typeof emergencyContact === "object"
          ? {
              name: String(emergencyContact.name || "").trim(),
              phone: String(emergencyContact.phone || "").trim(),
              relationship: String(emergencyContact.relationship || "").trim(),
            }
          : undefined,
    });

    req.session.regenerate((regenError) => {
      if (regenError) {
        return res.status(500).json({ message: "Unable to start registration session" });
      }
      req.session.user = {
        id: patient._id.toString(),
        role: patient.role,
      };

      req.session.save((error) => {
        if (error) {
          console.error("Registration session error:", error);
          return res.status(500).json({
            message: "Unable to save registration session",
          });
        }

        res.status(201).json({
          message: "Patient registered successfully",
          patient: safePatientPayload(patient),
        });
      });
    });
  } catch (error) {
    if (error.name === "ValidationError" || error.name === "CastError") {
      return res.status(400).json({ message: error.message });
    }
    console.error("Patient registration error:", error.message);
    res.status(500).json({
      message: "Patient registration failed",
    });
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

    req.session.regenerate((regenError) => {
      if (regenError) {
        return res.status(500).json({ message: "Unable to start login session" });
      }
      req.session.user = {
        id: patient._id.toString(),
        role: patient.role,
      };

      req.session.save((error) => {
        if (error) {
          console.error("Session save error:", error);
          return res.status(500).json({
            message: "Unable to save login session",
          });
        }

        res.json({
          message: "Login successful",
          patient: safePatientPayload(patient),
        });
      });
    });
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
