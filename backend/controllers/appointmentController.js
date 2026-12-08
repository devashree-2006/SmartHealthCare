const mongoose = require("mongoose");
const Appointment = require("../models/Appointment");
const Doctor = require("../models/Doctor");
const Patient = require("../models/Patient");
const logActivity = require("../utils/logActivity");
const {
  SLOT_DURATION_MINUTES,
  HOSPITAL_TIMEZONE,
  RESERVED_STATUSES,
  parseTimeToMinutes,
  formatSlotRangeLabel,
  istDateTimeToUtc,
  getIstDayOfWeek,
  normalizeAvailability,
  resolveAppointmentIntervalUtc,
  intervalsOverlap,
  generateDailySlots,
} = require("../utils/appointmentSlots");

class SlotBookingError extends Error {
  constructor(message, statusCode = 400, code = "SLOT_ERROR") {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

function formatAppointmentResponse(doc) {
  const obj = typeof doc.toObject === "function" ? doc.toObject() : { ...doc };
  const interval = resolveAppointmentIntervalUtc(obj);
  return {
    ...obj,
    durationMinutes: Number(obj.durationMinutes || SLOT_DURATION_MINUTES),
    timezone: obj.timezone || HOSPITAL_TIMEZONE,
    startTimeUtc: interval ? interval.startTimeUtc.toISOString() : null,
    endTimeUtc: interval ? interval.endTimeUtc.toISOString() : null,
    slotLabel: formatSlotRangeLabel(
      obj.appointmentTime,
      Number(obj.durationMinutes || SLOT_DURATION_MINUTES)
    ),
  };
}

async function fetchDoctorReservedAppointments(doctorId, dateStr, excludeId, session) {
  const dayStart = istDateTimeToUtc(dateStr, "00:00");
  const dayEnd = istDateTimeToUtc(dateStr, "23:59");
  const bufferMs = 60 * 60 * 1000;

  const query = {
    doctorId,
    status: { $in: RESERVED_STATUSES },
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
    $or: [
      { appointmentDate: dateStr },
      ...(dayStart && dayEnd
        ? [
            {
              startTimeUtc: {
                $lte: new Date(dayEnd.getTime() + bufferMs),
              },
              endTimeUtc: {
                $gte: new Date(dayStart.getTime() - bufferMs),
              },
            },
          ]
        : []),
    ],
  };

  const cursor = Appointment.find(query).select(
    "appointmentDate appointmentTime startTimeUtc endTimeUtc durationMinutes status"
  );
  if (session) cursor.session(session);
  return cursor.lean();
}

function hasOverlappingReservation(existingDocs, requestedStartUtc, requestedEndUtc) {
  for (const existing of existingDocs) {
    const interval = resolveAppointmentIntervalUtc(existing);
    if (!interval) continue;
    if (
      intervalsOverlap(
        interval.startTimeUtc,
        interval.endTimeUtc,
        requestedStartUtc,
        requestedEndUtc
      )
    ) {
      return true;
    }
  }
  return false;
}

function validateRequestedSlot({ doctor, appointmentDate, appointmentTime }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(appointmentDate || ""))) {
    throw new SlotBookingError("Choose a valid appointment date (YYYY-MM-DD).", 400);
  }
  const timeMins = parseTimeToMinutes(appointmentTime);
  if (timeMins === null) {
    throw new SlotBookingError("Choose a valid appointment time (HH:mm).", 400);
  }

  const startTimeUtc = istDateTimeToUtc(appointmentDate, appointmentTime);
  if (!startTimeUtc) {
    throw new SlotBookingError("Invalid calendar date or time.", 400);
  }
  const endTimeUtc = new Date(
    startTimeUtc.getTime() + SLOT_DURATION_MINUTES * 60 * 1000
  );

  if (startTimeUtc.getTime() <= Date.now()) {
    throw new SlotBookingError(
      "Appointments cannot be booked or rescheduled into the past.",
      400,
      "PAST_SLOT"
    );
  }

  const availability = normalizeAvailability(doctor.availability);
  const dayOfWeek = getIstDayOfWeek(appointmentDate);
  if (!availability.workingDays.includes(dayOfWeek)) {
    throw new SlotBookingError(
      `Dr. ${doctor.name.replace(/^Dr\.?\s*/i, "")} is not available on this day.`,
      400,
      "OUTSIDE_WORKING_DAYS"
    );
  }

  const availStartMins = parseTimeToMinutes(availability.startTime);
  const availEndMins = parseTimeToMinutes(availability.endTime);
  if (timeMins < availStartMins || timeMins + SLOT_DURATION_MINUTES > availEndMins) {
    throw new SlotBookingError(
      `Selected time is outside doctor's availability (${availability.startTime} - ${availability.endTime} IST).`,
      400,
      "OUTSIDE_AVAILABILITY"
    );
  }

  return {
    startTimeUtc,
    endTimeUtc,
    isGridAligned: (timeMins - availStartMins) % SLOT_DURATION_MINUTES === 0,
  };
}

async function runWithDoctorSlotTransaction(doctorId, work) {
  const maxRetries = 4;
  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    const session = await mongoose.startSession();
    try {
      let result;
      await session.withTransaction(async () => {
        // Acquire document write lock on the doctor row inside the transaction to prevent write skew
        const lockedDoctor = await Doctor.findOneAndUpdate(
          { _id: doctorId, isActive: true },
          { $inc: { __slotSeq: 1 } },
          { returnDocument: "after", session }
        ).select("name specialization availability isActive");

        if (!lockedDoctor) {
          throw new SlotBookingError("Doctor not found or inactive.", 404, "DOCTOR_NOT_FOUND");
        }

        result = await work(session, lockedDoctor);
      });
      return result;
    } catch (error) {
      if (error instanceof SlotBookingError) {
        throw error;
      }
      if (error?.code === 11000) {
        throw new SlotBookingError(
          "This 30-minute time slot was just booked by another patient. Please select another available slot.",
          409,
          "SLOT_ALREADY_BOOKED"
        );
      }
      const isTransient =
        error?.code === 112 ||
        error?.errorLabels?.includes?.("TransientTransactionError") ||
        /WriteConflict/i.test(error?.message || "");
      if (isTransient && attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 25 * attempt));
        continue;
      }
      throw error;
    } finally {
      await session.endSession();
    }
  }
}

exports.listDoctors = async (_req, res) => {
  const doctors = await Doctor.find({ isActive: true })
    .select("doctorCode name specialization qualification hospital experience departmentId availability")
    .sort({ name: 1 })
    .lean();
  res.json(
    doctors.map((doc) => ({
      ...doc,
      availability: normalizeAvailability(doc.availability),
    }))
  );
};

exports.getDoctorAvailability = async (req, res) => {
  try {
    const { doctorId, date } = req.query || {};
    if (!doctorId || !mongoose.isValidObjectId(doctorId)) {
      return res.status(400).json({ message: "A valid doctorId is required." });
    }
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(String(date)) || !istDateTimeToUtc(date, "12:00")) {
      return res.status(400).json({ message: "A valid date (YYYY-MM-DD) is required." });
    }

    const doctor = await Doctor.findOne({ _id: doctorId, isActive: true })
      .select("name specialization availability")
      .lean();
    if (!doctor) {
      return res.status(404).json({ message: "Doctor not found or inactive." });
    }

    const now = new Date();
    const { isWorkingDay, isPastDate, slots, availability } = generateDailySlots(
      doctor.availability,
      date,
      now
    );

    if (isPastDate || !isWorkingDay) {
      return res.json({
        doctorId: doctor._id,
        doctorName: doctor.name,
        specialization: doctor.specialization,
        date,
        timezone: HOSPITAL_TIMEZONE,
        slotDurationMinutes: SLOT_DURATION_MINUTES,
        availability,
        isWorkingDay,
        isPastDate,
        slots: [],
      });
    }

    const reserved = await fetchDoctorReservedAppointments(doctor._id, date);

    const enrichedSlots = slots.map((slot) => {
      const slotStartUtc = new Date(slot.startTimeUtc);
      const slotEndUtc = new Date(slot.endTimeUtc);
      const isBooked = hasOverlappingReservation(reserved, slotStartUtc, slotEndUtc);
      const available = !slot.isPast && !isBooked;
      return {
        ...slot,
        available,
        status: isBooked ? "booked" : slot.isPast ? "past" : "available",
      };
    });

    return res.json({
      doctorId: doctor._id,
      doctorName: doctor.name,
      specialization: doctor.specialization,
      date,
      timezone: HOSPITAL_TIMEZONE,
      slotDurationMinutes: SLOT_DURATION_MINUTES,
      availability,
      isWorkingDay,
      isPastDate,
      slots: enrichedSlots,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Unable to fetch availability." });
  }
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

    const patient = await Patient.findById(targetPatientId).select("fullName");
    if (!patient) return res.status(404).json({ message: "Patient not found." });

    const { appointment, doctor } = await runWithDoctorSlotTransaction(
      doctorId,
      async (session, lockedDoctor) => {
        const { startTimeUtc, endTimeUtc, isGridAligned } = validateRequestedSlot({
          doctor: lockedDoctor,
          appointmentDate,
          appointmentTime,
        });

        const reserved = await fetchDoctorReservedAppointments(
          doctorId,
          appointmentDate,
          null,
          session
        );

        if (hasOverlappingReservation(reserved, startTimeUtc, endTimeUtc)) {
          throw new SlotBookingError(
            "This 30-minute time slot is already booked or overlaps with an existing appointment.",
            409,
            "SLOT_CONFLICT"
          );
        }

        if (!isGridAligned) {
          throw new SlotBookingError(
            "Appointments must use fixed 30-minute slots aligned to the doctor's schedule.",
            400,
            "INVALID_SLOT_ALIGNMENT"
          );
        }

        const [created] = await Appointment.create(
          [
            {
              patientId: targetPatientId,
              doctorId,
              appointmentDate,
              appointmentTime: appointmentTime.trim(),
              startTimeUtc,
              endTimeUtc,
              durationMinutes: SLOT_DURATION_MINUTES,
              timezone: HOSPITAL_TIMEZONE,
              type: type?.trim() || "Consultation",
              reason: reason?.trim() || "",
              status: "Waiting",
            },
          ],
          { session }
        );

        return { appointment: created, doctor: lockedDoctor };
      }
    );

    if (role === "staff" || role === "admin") {
      await logActivity({
        action: "CREATE",
        module: "Appointment Management",
        description: `Scheduled appointment for ${patient.fullName} with ${doctor.name}`,
        recordId: appointment._id.toString(),
        performedBy: role === "admin" ? "Administrator" : "Hospital Staff",
      });
    }

    return res.status(201).json({
      message: "Appointment request created for 30-minute slot.",
      appointment: {
        ...formatAppointmentResponse(appointment),
        doctorName: doctor.name,
        patientName: patient.fullName,
      },
    });
  } catch (error) {
    if (error instanceof SlotBookingError) {
      return res.status(error.statusCode).json({
        message: error.message,
        code: error.code,
      });
    }
    return res.status(500).json({ message: error.message });
  }
};

exports.listPatientAppointments = async (req, res) => {
  const appointments = await Appointment.find({ patientId: req.session.user.id })
    .populate("doctorId", "name specialization")
    .sort({ appointmentDate: 1, appointmentTime: 1 });
  res.json(
    appointments.map((item) => ({
      ...formatAppointmentResponse(item),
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
      ...formatAppointmentResponse(item),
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
        ...formatAppointmentResponse(item),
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

    if (status !== undefined && !allowedStatuses.includes(status)) {
      return res.status(400).json({ message: "Invalid appointment status." });
    }

    const filter =
      role === "doctor"
        ? { _id: req.params.id, doctorId: req.session.user.id }
        : { _id: req.params.id };

    const existing = await Appointment.findOne(filter);
    if (!existing) {
      return res.status(404).json({ message: "Appointment not found." });
    }

    const updates = {};
    if (status !== undefined) updates.status = status;

    const isTimeChange =
      (role === "staff" || role === "admin") &&
      (appointmentDate !== undefined || appointmentTime !== undefined);

    if (isTimeChange) {
      updates.appointmentDate = appointmentDate ?? existing.appointmentDate;
      updates.appointmentTime = appointmentTime ?? existing.appointmentTime;
    }

    if (!Object.keys(updates).length) {
      return res.status(400).json({ message: "No valid appointment changes provided." });
    }

    const nextStatus = updates.status ?? existing.status;
    const needsSlotReservationCheck =
      RESERVED_STATUSES.includes(nextStatus) &&
      (isTimeChange || !RESERVED_STATUSES.includes(existing.status));

    let appointment;
    if (needsSlotReservationCheck) {
      const targetDate = updates.appointmentDate ?? existing.appointmentDate;
      const targetTime = updates.appointmentTime ?? existing.appointmentTime;

      appointment = await runWithDoctorSlotTransaction(
        existing.doctorId,
        async (session, lockedDoctor) => {
          const { startTimeUtc, endTimeUtc, isGridAligned } = validateRequestedSlot({
            doctor: lockedDoctor,
            appointmentDate: targetDate,
            appointmentTime: targetTime,
          });
          const reserved = await fetchDoctorReservedAppointments(
            existing.doctorId,
            targetDate,
            existing._id,
            session
          );
          if (hasOverlappingReservation(reserved, startTimeUtc, endTimeUtc)) {
            throw new SlotBookingError(
              "This time slot is already booked or overlaps with another appointment.",
              409,
              "SLOT_CONFLICT"
            );
          }
          if (!isGridAligned) {
            throw new SlotBookingError(
              "Appointments must use fixed 30-minute slots aligned to the doctor's schedule.",
              400,
              "INVALID_SLOT_ALIGNMENT"
            );
          }

          updates.startTimeUtc = startTimeUtc;
          updates.endTimeUtc = endTimeUtc;
          updates.timezone = HOSPITAL_TIMEZONE;

          return Appointment.findOneAndUpdate(filter, updates, {
            returnDocument: "after",
            runValidators: true,
            session,
          });
        }
      );
    } else {
      appointment = await Appointment.findOneAndUpdate(filter, updates, {
        returnDocument: "after",
        runValidators: true,
      });
    }

    if (!appointment) return res.status(404).json({ message: "Appointment not found." });

    if (role === "staff" || role === "admin") {
      await logActivity({
        action: "UPDATE",
        module: "Appointment Management",
        description: `Updated appointment ${appointment._id} (${JSON.stringify({
          status: appointment.status,
          appointmentDate: appointment.appointmentDate,
          appointmentTime: appointment.appointmentTime,
        })})`,
        recordId: appointment._id.toString(),
        performedBy: role === "admin" ? "Administrator" : "Hospital Staff",
      });
    }

    return res.json({
      message: "Appointment status updated.",
      appointment: formatAppointmentResponse(appointment),
    });
  } catch (error) {
    if (error instanceof SlotBookingError) {
      return res.status(error.statusCode).json({
        message: error.message,
        code: error.code,
      });
    }
    return res.status(400).json({ message: error.message });
  }
};

exports.updatePatientAppointment = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid appointment ID." });
    }
    const { appointmentDate, appointmentTime, status } = req.body || {};

    if (status === "Cancelled" && appointmentDate === undefined && appointmentTime === undefined) {
      const cancelled = await Appointment.findOneAndUpdate(
        {
          _id: req.params.id,
          patientId: req.session.user.id,
          status: { $in: RESERVED_STATUSES },
        },
        { status: "Cancelled" },
        { returnDocument: "after", runValidators: true }
      );
      if (!cancelled) {
        return res.status(404).json({ message: "Active appointment not found." });
      }
      return res.json({
        message: "Appointment cancelled and time slot released.",
        appointment: formatAppointmentResponse(cancelled),
      });
    }

    if (appointmentDate === undefined && appointmentTime === undefined) {
      return res
        .status(400)
        .json({ message: "No valid appointment changes provided." });
    }

    const existing = await Appointment.findOne({
      _id: req.params.id,
      patientId: req.session.user.id,
      status: { $in: RESERVED_STATUSES },
    });
    if (!existing) {
      return res.status(404).json({ message: "Active appointment not found." });
    }

    const targetDate = appointmentDate ?? existing.appointmentDate;
    const targetTime = appointmentTime ?? existing.appointmentTime;

    const updated = await runWithDoctorSlotTransaction(
      existing.doctorId,
      async (session, lockedDoctor) => {
        const { startTimeUtc, endTimeUtc, isGridAligned } = validateRequestedSlot({
          doctor: lockedDoctor,
          appointmentDate: targetDate,
          appointmentTime: targetTime,
        });

        const reserved = await fetchDoctorReservedAppointments(
          existing.doctorId,
          targetDate,
          existing._id,
          session
        );
        if (hasOverlappingReservation(reserved, startTimeUtc, endTimeUtc)) {
          throw new SlotBookingError(
            "This 30-minute time slot is already booked or overlaps with an existing appointment.",
            409,
            "SLOT_CONFLICT"
          );
        }
        if (!isGridAligned) {
          throw new SlotBookingError(
            "Appointments must use fixed 30-minute slots aligned to the doctor's schedule.",
            400,
            "INVALID_SLOT_ALIGNMENT"
          );
        }

        return Appointment.findOneAndUpdate(
          {
            _id: existing._id,
            patientId: req.session.user.id,
            status: { $in: RESERVED_STATUSES },
          },
          {
            appointmentDate: targetDate,
            appointmentTime: targetTime.trim(),
            startTimeUtc,
            endTimeUtc,
            timezone: HOSPITAL_TIMEZONE,
          },
          { returnDocument: "after", runValidators: true, session }
        );
      }
    );

    if (!updated) {
      return res.status(404).json({ message: "Active appointment not found." });
    }

    return res.json({
      message: "Appointment rescheduled.",
      appointment: formatAppointmentResponse(updated),
    });
  } catch (error) {
    if (error instanceof SlotBookingError) {
      return res.status(error.statusCode).json({
        message: error.message,
        code: error.code,
      });
    }
    return res.status(500).json({ message: error.message });
  }
};
