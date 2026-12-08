const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const Doctor = require("../models/Doctor");
const Department = require("../models/Department");
const Appointment = require("../models/Appointment");
const Admission = require("../models/Admission");
const Patient = require("../models/Patient");
const logActivity = require("../utils/logActivity");
const { clearActiveAccountCache } = require("../middleware/authMiddleware");
const {
  SLOT_DURATION_MINUTES,
  normalizeAvailability,
  parseTimeToMinutes,
} = require("../utils/appointmentSlots");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseValidatedAvailability(rawAvailability, fallback) {
  if (rawAvailability === undefined) {
    return { value: fallback };
  }
  if (!rawAvailability || typeof rawAvailability !== "object") {
    return { error: "Availability must be an object with startTime and endTime." };
  }
  const startTime = String(rawAvailability.startTime || "").trim();
  const endTime = String(rawAvailability.endTime || "").trim();
  const startMins = parseTimeToMinutes(startTime);
  const endMins = parseTimeToMinutes(endTime);
  if (startMins === null || endMins === null) {
    return { error: "Availability startTime and endTime must use HH:mm format." };
  }
  if (endMins - startMins < SLOT_DURATION_MINUTES) {
    return {
      error: `Doctor availability window must be at least ${SLOT_DURATION_MINUTES} minutes.`,
    };
  }

  let workingDays = fallback?.workingDays || [1, 2, 3, 4, 5, 6];
  if (rawAvailability.workingDays !== undefined) {
    if (!Array.isArray(rawAvailability.workingDays) || rawAvailability.workingDays.length === 0) {
      return { error: "Select at least one working day for doctor availability." };
    }
    const cleaned = [
      ...new Set(
        rawAvailability.workingDays
          .map(Number)
          .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
      ),
    ].sort((a, b) => a - b);
    if (!cleaned.length) {
      return { error: "Working days must use weekday numbers 0 (Sun) through 6 (Sat)." };
    }
    workingDays = cleaned;
  }

  return {
    value: { startTime, endTime, workingDays },
  };
}

const getActorLabel = (req) =>
  req.session?.user?.name || req.session?.user?.email || "Administrator";

const publicDoctor = (doctor) => ({
  id: doctor._id,
  _id: doctor._id,
  doctorCode: doctor.doctorCode || "",
  name: doctor.name,
  email: doctor.email,
  phone: doctor.phone,
  specialization: doctor.specialization,
  departmentId: doctor.departmentId || null,
  qualification: doctor.qualification,
  experience: doctor.experience,
  hospital: doctor.hospital,
  hospitalId: doctor.hospitalId || null,
  isActive: doctor.isActive !== false,
  availability: normalizeAvailability(doctor.availability),
  role: doctor.role,
  createdAt: doctor.createdAt,
  updatedAt: doctor.updatedAt,
});

exports.loginDoctor = async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required." });
    }

    const doctor = await Doctor.findOne({
      email: email.toLowerCase().trim(),
    }).select("+password");

    if (!doctor || !doctor.isActive || !(await bcrypt.compare(password, doctor.password))) {
      return res.status(401).json({ message: "Invalid email or password." });
    }
    clearActiveAccountCache("doctor", doctor._id);

    req.session.regenerate((regenError) => {
      if (regenError) {
        return res.status(500).json({ message: "Unable to start login session." });
      }
      req.session.user = { id: doctor._id.toString(), role: "doctor" };
      req.session.save((error) => {
        if (error) {
          return res.status(500).json({ message: "Unable to save login session." });
        }
        res.json({ message: "Login successful.", doctor: publicDoctor(doctor) });
      });
    });
  } catch (error) {
    res.status(500).json({ message: "Doctor login failed." });
  }
};

exports.getDoctorProfile = async (req, res) => {
  try {
    const doctor = await Doctor.findById(req.session.user.id)
      .populate("departmentId", "name code floor")
      .select("-password");
    if (!doctor) return res.status(404).json({ message: "Doctor not found." });
    res.json(publicDoctor(doctor));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.updateDoctorProfile = async (req, res) => {
  try {
    const allowed = [
      "name",
      "phone",
      "specialization",
      "qualification",
      "experience",
      "hospital",
    ];
    const updates = Object.fromEntries(
      allowed
        .filter((key) => req.body?.[key] !== undefined)
        .map((key) => [key, req.body[key]])
    );

    if (req.body?.availability !== undefined) {
      const parsed = parseValidatedAvailability(req.body.availability);
      if (parsed.error) {
        return res.status(400).json({ message: parsed.error });
      }
      updates.availability = parsed.value;
    }

    const doctor = await Doctor.findByIdAndUpdate(req.session.user.id, updates, {
      new: true,
      runValidators: true,
    }).select("-password");

    if (!doctor) return res.status(404).json({ message: "Doctor not found." });
    res.json({ message: "Profile updated.", doctor: publicDoctor(doctor) });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// Public doctor directory — intentionally excludes email/PII
exports.listDoctors = async (_req, res) => {
  try {
    const doctors = await Doctor.find({ isActive: true })
      .populate("departmentId", "name code")
      .select(
        "doctorCode name specialization qualification hospital experience departmentId availability"
      )
      .sort({ name: 1 });
    res.json(doctors);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Authenticated clinical directory (Admin/Staff/Doctor)
exports.listDoctorsAuthenticated = async (_req, res) => {
  try {
    const doctors = await Doctor.find()
      .populate("departmentId", "name code floor")
      .select("-password")
      .sort({ name: 1 });
    res.json(doctors);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Permitted patients for the signed-in doctor (appointments + active/past admissions)
exports.listDoctorPatients = async (req, res) => {
  try {
    const doctorId = req.session.user.id;
    const [apptPatientIds, admissionPatientIds] = await Promise.all([
      Appointment.distinct("patientId", { doctorId }),
      Admission.distinct("patientId", { attendingDoctorId: doctorId }),
    ]);

    const patientIds = [
      ...new Set([
        ...apptPatientIds.map((id) => id.toString()),
        ...admissionPatientIds.map((id) => id.toString()),
      ]),
    ];

    if (patientIds.length === 0) {
      return res.json([]);
    }

    const patients = await Patient.find({ _id: { $in: patientIds } })
      .select("patientCode fullName phone age gender bloodGroup medicalHistory")
      .sort({ fullName: 1 });

    res.json(patients);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Admin: Create doctor account
exports.createDoctorByAdmin = async (req, res) => {
  try {
    const {
      doctorCode,
      name,
      email,
      password,
      phone,
      specialization,
      departmentId,
      qualification,
      experience,
      hospital,
      isActive,
      availability,
    } = req.body || {};

    if (!name?.trim() || !email?.trim() || !password || !specialization?.trim()) {
      return res.status(400).json({
        message: "Name, email, specialization, and initial password are required.",
      });
    }

    const normalizedEmail = email.toLowerCase().trim();
    if (!EMAIL_REGEX.test(normalizedEmail)) {
      return res.status(400).json({ message: "Please provide a valid email address." });
    }
    if (typeof password !== "string" || password.length < 8) {
      return res.status(400).json({
        message: "Doctor password must contain at least 8 characters.",
      });
    }

    const normalizedCode = doctorCode?.trim()
      ? doctorCode.trim().toUpperCase()
      : `DOC-${Date.now().toString(36).slice(-4).toUpperCase()}`;

    const duplicate = await Doctor.findOne({
      $or: [{ email: normalizedEmail }, { doctorCode: normalizedCode }],
    });
    if (duplicate) {
      return res.status(409).json({
        message:
          duplicate.email === normalizedEmail
            ? "Doctor email is already registered."
            : "Doctor code already exists.",
      });
    }

    let validDeptId = null;
    if (departmentId) {
      if (!mongoose.isValidObjectId(departmentId)) {
        return res.status(400).json({ message: "Invalid departmentId." });
      }
      const deptExists = await Department.exists({ _id: departmentId });
      if (!deptExists) {
        return res.status(404).json({ message: "Department not found." });
      }
      validDeptId = departmentId;
    }

    const parsedAvailability = parseValidatedAvailability(
      availability,
      normalizeAvailability(null)
    );
    if (parsedAvailability.error) {
      return res.status(400).json({ message: parsedAvailability.error });
    }

    const doctor = await Doctor.create({
      doctorCode: normalizedCode,
      name: name.trim(),
      email: normalizedEmail,
      phone: phone?.trim() || "",
      specialization: specialization.trim(),
      departmentId: validDeptId,
      qualification: qualification?.trim() || "",
      experience: Number.isFinite(Number(experience)) ? Number(experience) : 0,
      hospital: hospital?.trim() || "CareSync Main Hospital",
      isActive: isActive !== undefined ? Boolean(isActive) : true,
      availability: parsedAvailability.value,
      password: await bcrypt.hash(password, 12),
    });

    await logActivity({
      action: "CREATE",
      module: "Doctor Management",
      description: `Created doctor ${doctor.name} (${doctor.doctorCode})`,
      recordId: doctor._id.toString(),
      performedBy: getActorLabel(req),
    });

    const populated = await Doctor.findById(doctor._id)
      .populate("departmentId", "name code floor")
      .select("-password");
    res.status(201).json({
      message: "Doctor account created successfully.",
      doctor: publicDoctor(populated),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "Doctor email or code already exists." });
    }
    res.status(400).json({ message: error.message });
  }
};

// Admin: Update allowlisted doctor fields
exports.updateDoctorByAdmin = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid doctor ID." });
    }

    const body = req.body || {};
    const updates = {};

    if (body.name !== undefined) {
      if (!String(body.name).trim()) {
        return res.status(400).json({ message: "Doctor name cannot be empty." });
      }
      updates.name = String(body.name).trim();
    }
    if (body.email !== undefined) {
      const normalizedEmail = String(body.email).trim().toLowerCase();
      if (!EMAIL_REGEX.test(normalizedEmail)) {
        return res.status(400).json({ message: "Please provide a valid email address." });
      }
      const dup = await Doctor.exists({
        email: normalizedEmail,
        _id: { $ne: req.params.id },
      });
      if (dup) {
        return res.status(409).json({ message: "Another doctor already uses this email." });
      }
      updates.email = normalizedEmail;
    }
    if (body.doctorCode !== undefined && String(body.doctorCode).trim()) {
      const normalizedCode = String(body.doctorCode).trim().toUpperCase();
      const dupCode = await Doctor.exists({
        doctorCode: normalizedCode,
        _id: { $ne: req.params.id },
      });
      if (dupCode) {
        return res.status(409).json({ message: "Doctor code already exists." });
      }
      updates.doctorCode = normalizedCode;
    }
    if (body.phone !== undefined) updates.phone = String(body.phone).trim();
    if (body.specialization !== undefined) {
      if (!String(body.specialization).trim()) {
        return res.status(400).json({ message: "Specialization cannot be empty." });
      }
      updates.specialization = String(body.specialization).trim();
    }
    if (body.qualification !== undefined) {
      updates.qualification = String(body.qualification).trim();
    }
    if (body.hospital !== undefined) {
      updates.hospital = String(body.hospital).trim() || "CareSync Main Hospital";
    }
    if (body.experience !== undefined) {
      const exp = Number(body.experience);
      if (Number.isNaN(exp) || exp < 0) {
        return res.status(400).json({ message: "Experience must be a valid number." });
      }
      updates.experience = exp;
    }
    if (body.availability !== undefined) {
      const parsedAvailability = parseValidatedAvailability(body.availability);
      if (parsedAvailability.error) {
        return res.status(400).json({ message: parsedAvailability.error });
      }
      updates.availability = parsedAvailability.value;
    }
    if (body.departmentId !== undefined) {
      if (!body.departmentId) {
        updates.departmentId = null;
      } else if (!mongoose.isValidObjectId(body.departmentId)) {
        return res.status(400).json({ message: "Invalid departmentId." });
      } else {
        const deptExists = await Department.exists({ _id: body.departmentId });
        if (!deptExists) {
          return res.status(404).json({ message: "Department not found." });
        }
        updates.departmentId = body.departmentId;
      }
    }

    if (!Object.keys(updates).length) {
      return res.status(400).json({ message: "No valid doctor fields provided." });
    }

    const updated = await Doctor.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    })
      .populate("departmentId", "name code floor")
      .select("-password");

    if (!updated) {
      return res.status(404).json({ message: "Doctor not found." });
    }

    await logActivity({
      action: "UPDATE",
      module: "Doctor Management",
      description: `Updated doctor ${updated.name} (${updated.doctorCode || updated._id})`,
      recordId: updated._id.toString(),
      performedBy: getActorLabel(req),
    });

    res.json({
      message: "Doctor updated successfully.",
      doctor: publicDoctor(updated),
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// Admin: Activate / deactivate doctor account
exports.updateDoctorStatusByAdmin = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid doctor ID." });
    }

    const doctor = await Doctor.findById(req.params.id)
      .populate("departmentId", "name code floor")
      .select("-password");
    if (!doctor) {
      return res.status(404).json({ message: "Doctor not found." });
    }

    const nextActive =
      typeof req.body?.isActive === "boolean"
        ? req.body.isActive
        : !doctor.isActive;

    doctor.isActive = nextActive;
    await doctor.save();
    clearActiveAccountCache("doctor", doctor._id);

    await logActivity({
      action: "UPDATE",
      module: "Doctor Management",
      description: `${nextActive ? "Activated" : "Deactivated"} doctor ${doctor.name}`,
      recordId: doctor._id.toString(),
      performedBy: getActorLabel(req),
    });

    res.json({
      message: `Doctor account ${nextActive ? "activated" : "deactivated"} successfully.`,
      doctor: publicDoctor(doctor),
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

exports.publicDoctor = publicDoctor;
