const SLOT_DURATION_MINUTES = 30;
const HOSPITAL_TIMEZONE = "Asia/Kolkata";
const RESERVED_STATUSES = ["Waiting", "Confirmed"];
const DEFAULT_AVAILABILITY = {
  startTime: "09:00",
  endTime: "17:00",
  workingDays: [1, 2, 3, 4, 5, 6],
};

function parseTimeToMinutes(timeStr) {
  if (typeof timeStr !== "string" || !/^\d{2}:\d{2}$/.test(timeStr.trim())) {
    return null;
  }
  const [hoursStr, minsStr] = timeStr.trim().split(":");
  const hours = Number(hoursStr);
  const mins = Number(minsStr);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(mins) ||
    hours < 0 ||
    hours > 23 ||
    mins < 0 ||
    mins > 59
  ) {
    return null;
  }
  return hours * 60 + mins;
}

function minutesToTimeStr(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

function formatTime12h(timeStr) {
  const mins = parseTimeToMinutes(timeStr);
  if (mins === null) return timeStr || "";
  const hours24 = Math.floor(mins / 60);
  const m = mins % 60;
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 || 12;
  return `${String(hours12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${period}`;
}

function formatSlotRangeLabel(startTime, durationMinutes = SLOT_DURATION_MINUTES) {
  const startMins = parseTimeToMinutes(startTime);
  if (startMins === null) return startTime || "";
  const endTime = minutesToTimeStr(startMins + durationMinutes);
  return `${formatTime12h(startTime)} – ${formatTime12h(endTime)}`;
}

function istDateTimeToUtc(dateStr, timeStr) {
  if (
    typeof dateStr !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim()) ||
    parseTimeToMinutes(timeStr) === null
  ) {
    return null;
  }
  const [y, m, d] = dateStr.split("-").map(Number);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() + 1 !== m ||
    check.getUTCDate() !== d
  ) {
    return null;
  }

  // Asia/Kolkata is fixed UTC+05:30 with no daylight saving transitions
  const utc = new Date(`${dateStr}T${timeStr.trim()}:00+05:30`);
  return Number.isNaN(utc.getTime()) ? null : utc;
}

function getIstTodayDateStr(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: HOSPITAL_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

function getIstDayOfWeek(dateStr) {
  const noonUtc = istDateTimeToUtc(dateStr, "12:00");
  if (!noonUtc) return null;
  // Day at 12:00 IST in UTC is guaranteed to have the same calendar day in IST
  return new Date(noonUtc.getTime() + 330 * 60 * 1000).getUTCDay();
}

function normalizeAvailability(raw) {
  const startMins = parseTimeToMinutes(raw?.startTime);
  const endMins = parseTimeToMinutes(raw?.endTime);

  const validWindow =
    startMins !== null &&
    endMins !== null &&
    endMins - startMins >= SLOT_DURATION_MINUTES;

  const workingDays = Array.isArray(raw?.workingDays) && raw.workingDays.length > 0
    ? [
        ...new Set(
          raw.workingDays
            .map(Number)
            .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
        ),
      ].sort((a, b) => a - b)
    : [...DEFAULT_AVAILABILITY.workingDays];

  return {
    startTime: validWindow ? raw.startTime.trim() : DEFAULT_AVAILABILITY.startTime,
    endTime: validWindow ? raw.endTime.trim() : DEFAULT_AVAILABILITY.endTime,
    workingDays: workingDays.length > 0 ? workingDays : [...DEFAULT_AVAILABILITY.workingDays],
  };
}

function resolveAppointmentIntervalUtc(appt) {
  if (appt?.startTimeUtc && appt?.endTimeUtc) {
    return {
      startTimeUtc: new Date(appt.startTimeUtc),
      endTimeUtc: new Date(appt.endTimeUtc),
    };
  }
  const startTimeUtc = istDateTimeToUtc(appt?.appointmentDate, appt?.appointmentTime);
  if (!startTimeUtc) return null;
  const duration = Number(appt?.durationMinutes || SLOT_DURATION_MINUTES);
  return {
    startTimeUtc,
    endTimeUtc: new Date(startTimeUtc.getTime() + duration * 60 * 1000),
  };
}

function intervalsOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart.getTime() < bEnd.getTime() && aEnd.getTime() > bStart.getTime();
}

function generateDailySlots(availability, dateStr, now = new Date()) {
  const normalized = normalizeAvailability(availability);
  const dayOfWeek = getIstDayOfWeek(dateStr);
  if (dayOfWeek === null) {
    return {
      isWorkingDay: false,
      isPastDate: false,
      slots: [],
      availability: normalized,
    };
  }

  const todayIst = getIstTodayDateStr(now);
  const isPastDate = dateStr < todayIst;
  const isWorkingDay = normalized.workingDays.includes(dayOfWeek);

  if (isPastDate || !isWorkingDay) {
    return {
      isWorkingDay,
      isPastDate,
      slots: [],
      availability: normalized,
    };
  }

  const startMins = parseTimeToMinutes(normalized.startTime);
  const endMins = parseTimeToMinutes(normalized.endTime);
  const slots = [];

  for (
    let cursor = startMins;
    cursor + SLOT_DURATION_MINUTES <= endMins;
    cursor += SLOT_DURATION_MINUTES
  ) {
    const slotStartStr = minutesToTimeStr(cursor);
    const slotEndStr = minutesToTimeStr(cursor + SLOT_DURATION_MINUTES);
    const startTimeUtc = istDateTimeToUtc(dateStr, slotStartStr);
    const endTimeUtc = istDateTimeToUtc(dateStr, slotEndStr);
    const isPast = startTimeUtc ? startTimeUtc.getTime() <= now.getTime() : false;

    slots.push({
      startTime: slotStartStr,
      endTime: slotEndStr,
      label: formatSlotRangeLabel(slotStartStr, SLOT_DURATION_MINUTES),
      startTimeUtc: startTimeUtc ? startTimeUtc.toISOString() : null,
      endTimeUtc: endTimeUtc ? endTimeUtc.toISOString() : null,
      isPast,
    });
  }

  return {
    isWorkingDay,
    isPastDate,
    slots,
    availability: normalized,
  };
}

module.exports = {
  SLOT_DURATION_MINUTES,
  HOSPITAL_TIMEZONE,
  RESERVED_STATUSES,
  DEFAULT_AVAILABILITY,
  parseTimeToMinutes,
  minutesToTimeStr,
  formatTime12h,
  formatSlotRangeLabel,
  istDateTimeToUtc,
  getIstTodayDateStr,
  getIstDayOfWeek,
  normalizeAvailability,
  resolveAppointmentIntervalUtc,
  intervalsOverlap,
  generateDailySlots,
};
