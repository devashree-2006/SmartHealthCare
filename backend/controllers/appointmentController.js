const mongoose = require("mongoose");
const Appointment = require("../models/Appointment");
const Doctor = require("../models/Doctor");
const Patient = require("../models/Patient");
const logActivity = require("../utils/logActivity");

exports.listDoctors = async (_req, res) => {
  const doctors = await Doctor.find({ isActive: true })
    .select("name specialization qualification hospital experience departmentId")
    .sort({ name: 1 });
  res.json(doctors);
};

exports.createAppointment = async (req, res) => {
  try {
    const role = req.session.user.role;
    const {
      doctorId,
      patientId: requestedPatientId,
      appointmentDate,
      appointmentTime,
      type,
      reason,
    } = req.body || {};

    const targetPatientId =
      role === "patient" ? req.session.user.id : requestedPatientId;

    if (
      !mongoose.isValidObjectId(doctorId) ||
      !mongoose.isValidObjectId(targetPatientId) ||
      !appointmentDate ||
      !appointmentTime
    ) {
      return res
        .status(400)
        .json({ message: "Doctor, patient, date and time are required." });
    }
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate) ||
      appointmentDate < new Date().toISOString().slice(0, 10)
    ) {
      return res
        .status(400)
        .json({ message: "Choose a valid future appointment date." });
    }
    if (!/^\d{2}:\d{2}$/.test(appointmentTime)) {
      return res
        .status(400)
        .json({ message: "Choose a valid appointment time." });
    }

    const [doctor, patient] = await Promise.all([
      Doctor.findById(doctorId).select("name specialization"),
      Patient.findById(targetPatientId).select("fullName"),
    ]);

    if (!doctor) return res.status(404).json({ message: "Doctor not found." });
    if (!patient) return res.status(404).json({ message: "Patient not found." });

    const appointment = await Appointment.create({
      patientId: targetPatientId,
      doctorId,
      appointmentDate,
      appointmentTime,
      type: type?.trim() || "Consultation",
      reason: reason?.trim() || "",
      status: "Waiting",
    });

    if (role === "staff" || role === "admin") {
      await logActivity({
        action: "CREATE",
        module: "Appointment Management",
        description: `Scheduled appointment for ${patient.fullName} with ${doctor.name}`,
        recordId: appointment._id.toString(),
        performedBy: role === "admin" ? "Administrator" : "Hospital Staff",
      });
    }

    res.status(201).json({
      message: "Appointment request created.",
      appointment: {
        ...appointment.toObject(),
        doctorName: doctor.name,
        patientName: patient.fullName,
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.listPatientAppointments = async (req, res) => {
  const appointments = await Appointment.find({ patientId: req.session.user.id })
    .populate("doctorId", "name specialization")
    .sort({ appointmentDate: 1, appointmentTime: 1 });
  res.json(
    appointments.map((item) => ({
      ...item.toObject(),
      doctorName: item.doctorId?.name || "Doctor",
      specialization: item.doctorId?.specialization || "",
    }))
  );
};

exports.listDoctorAppointments = async (req, res) => {
  const appointments = await Appointment.find({ doctorId: req.session.user.id })
    .populate("patientId", "fullName email phone patientCode age gender bloodGroup")
    .sort({ appointmentDate: 1, appointmentTime: 1 });
  res.json(
    appointments.map((item) => ({
      ...item.toObject(),
      patientName: item.patientId?.fullName || "Patient",
      patientEmail: item.patientId?.email || "",
      patientPhone: item.patientId?.phone || "",
      patientId: item.patientId?._id,
    }))
  );
};

// Staff & Admin view all hospital appointments
exports.listAllAppointments = async (req, res) => {
  try {
    const query = {};
    if (req.query.status && req.query.status !== "All") {
      query.status = req.query.status;
    }
    if (req.query.doctorId && mongoose.isValidObjectId(req.query.doctorId)) {
      query.doctorId = req.query.doctorId;
    }
    if (req.query.patientId && mongoose.isValidObjectId(req.query.patientId)) {
      query.patientId = req.query.patientId;
    }

    const appointments = await Appointment.find(query)
      .populate("patientId", "fullName phone patientCode")
      .populate("doctorId", "name specialization")
      .sort({ appointmentDate: 1, appointmentTime: 1 });

    res.json(
      appointments.map((item) => ({
        ...item.toObject(),
        patientName: item.patientId?.fullName || "Patient",
        patientPhone: item.patientId?.phone || "",
        doctorName: item.doctorId?.name || "Doctor",
        specialization: item.doctorId?.specialization || "",
      }))
    );
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.updateAppointmentStatus = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid appointment ID." });
    }
    const { status, appointmentDate, appointmentTime } = req.body || {};
    const role = req.session.user.role;

    const allowedStatuses =
      role === "doctor"
        ? ["Confirmed", "Rejected", "Completed"]
        : ["Waiting", "Confirmed", "Rejected", "Completed", "Cancelled"];

    const updates = {};
    if (status !== undefined) {
      if (!allowedStatuses.includes(status)) {
        return res.status(400).json({ message: "Invalid appointment status." });
      }
      updates.status = status;
    }

    if (role === "staff" || role === "admin") {
      if (appointmentDate !== undefined) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate)) {
          return res.status(400).json({ message: "Invalid appointment date." });
        }
        updates.appointmentDate = appointmentDate;
      }
      if (appointmentTime !== undefined) {
        if (!/^\d{2}:\d{2}$/.test(appointmentTime)) {
          return res.status(400).json({ message: "Invalid appointment time." });
        }
        updates.appointmentTime = appointmentTime;
      }
    }

    if (!Object.keys(updates).length) {
      return res.status(400).json({ message: "No valid appointment changes provided." });
    }

    const filter =
      role === "doctor"
        ? { _id: req.params.id, doctorId: req.session.user.id }
        : { _id: req.params.id };

    const appointment = await Appointment.findOneAndUpdate(filter, updates, {
      new: true,
      runValidators: true,
    });
    if (!appointment) return res.status(404).json({ message: "Appointment not found." });

    if (role === "staff" || role === "admin") {
      await logActivity({
        action: "UPDATE",
        module: "Appointment Management",
        description: `Updated appointment ${appointment._id} (${JSON.stringify(updates)})`,
        recordId: appointment._id.toString(),
        performedBy: role === "admin" ? "Administrator" : "Hospital Staff",
      });
    }

    res.json({ message: "Appointment status updated.", appointment });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

exports.updatePatientAppointment = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid appointment ID." });
  }
  const { appointmentDate, appointmentTime, status } = req.body || {};
  const updates = {};
  if (appointmentDate !== undefined) updates.appointmentDate = appointmentDate;
  if (appointmentTime !== undefined) updates.appointmentTime = appointmentTime;
  if (
    appointmentDate !== undefined &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate) ||
      appointmentDate < new Date().toISOString().slice(0, 10))
  ) {
    return res
      .status(400)
      .json({ message: "Choose a valid future appointment date." });
  }
  if (appointmentTime !== undefined && !/^\d{2}:\d{2}$/.test(appointmentTime)) {
    return res.status(400).json({ message: "Choose a valid appointment time." });
  }
  if (status === "Cancelled") updates.status = status;
  if (!Object.keys(updates).length) {
    return res
      .status(400)
      .json({ message: "No valid appointment changes provided." });
  }
  const appointment = await Appointment.findOneAndUpdate(
    {
      _id: req.params.id,
      patientId: req.session.user.id,
      status: { $in: ["Waiting", "Confirmed"] },
    },
    updates,
    { new: true, runValidators: true }
  );
  if (!appointment) {
    return res.status(404).json({ message: "Active appointment not found." });
  }
  res.json({ message: "Appointment updated.", appointment });
};
