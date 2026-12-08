import { apiRequest } from "./api";

const request = (path, method = "GET", body) =>
  apiRequest(path, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const buildQuery = (params = {}) => {
  const entries = Object.entries(params).filter(
    ([, value]) => value !== undefined && value !== null && value !== ""
  );
  if (!entries.length) return "";
  return `?${new URLSearchParams(entries).toString()}`;
};

// Notifications
export const getNotifications = () => request("/notifications");
export const createNotification = (data) => request("/notifications", "POST", data);
export const markNotificationRead = (id) => request(`/notifications/${id}/read`, "PATCH");

// Departments & Wards
export const getDepartments = (includeInactive = false) =>
  request(`/departments${buildQuery({ includeInactive: includeInactive ? "true" : undefined })}`);
export const createDepartment = (data) => request("/departments", "POST", data);
export const updateDepartment = (id, data) => request(`/departments/${id}`, "PUT", data);
export const deleteDepartment = (id) => request(`/departments/${id}`, "DELETE");

export const getWards = (includeInactive = false) =>
  request(`/wards${buildQuery({ includeInactive: includeInactive ? "true" : undefined })}`);
export const createWard = (data) => request("/wards", "POST", data);
export const updateWard = (id, data) => request(`/wards/${id}`, "PUT", data);
export const deleteWard = (id) => request(`/wards/${id}`, "DELETE");

// Beds & Admissions
export const updateBedStatus = (id, status) =>
  request(`/beds/${id}/status`, "PATCH", { status });

export const getAdmissions = (params = {}) =>
  request(`/admissions${buildQuery(params)}`);
export const createAdmission = (data) => request("/admissions", "POST", data);
export const transferAdmissionBed = (id, data) =>
  request(`/admissions/${id}/transfer-bed`, "PATCH", data);
export const dischargeAdmission = (id, data) =>
  request(`/admissions/${id}/discharge`, "PATCH", data);

// Patients
export const getPatientProfile = () => request("/patients/profile");
export const updatePatientProfile = (data) => request("/patients/profile", "PUT", data);
export const getPatients = (search = "") =>
  request(`/patients${buildQuery({ search: search.trim() || undefined })}`);
export const getPatientById = (id) => request(`/patients/${id}`);
export const registerPatientByStaff = (data) =>
  request("/patients/staff-register", "POST", data);
export const updatePatientByStaff = (id, data) => request(`/patients/${id}`, "PUT", data);

// Doctors
export const getDoctorDirectory = () => request("/doctors/directory");
export const getDoctorPatients = () => request("/doctors/patients");
export const getDoctorProfile = () => request("/doctors/profile");
export const updateDoctorProfile = (data) => request("/doctors/profile", "PUT", data);

// Appointments
export const getAllAppointments = (params = {}) =>
  request(`/appointments${buildQuery(params)}`);
export const getAppointmentAvailability = (doctorId, date) =>
  request(`/appointments/availability${buildQuery({ doctorId, date })}`);
export const createAppointment = (data) => request("/appointments", "POST", data);
export const updateAppointmentStatus = (id, data) =>
  request(`/appointments/${id}/status`, "PATCH", data);

// Medical Records & Prescriptions
export const getMyMedicalRecords = () => request("/medical-records/mine");
export const getMedicalRecords = (params = {}) =>
  request(`/medical-records${buildQuery(params)}`);
export const createMedicalRecord = (data) => request("/medical-records", "POST", data);

export const getMyPrescriptions = () => request("/prescriptions/mine");
export const getPrescriptions = (params = {}) =>
  request(`/prescriptions${buildQuery(params)}`);
export const createPrescription = (data) => request("/prescriptions", "POST", data);
export const updatePrescriptionStatus = (id, status) =>
  request(`/prescriptions/${id}/status`, "PATCH", { status });

// Feedback & Emergency Alerts
export const getFeedback = () => request("/feedback");
export const createFeedback = (data) => request("/feedback", "POST", data);
export const reviewFeedback = (id, data) => request(`/feedback/${id}`, "PATCH", data);

export const getEmergencyAlerts = () => request("/emergency-alerts");
export const createEmergencyAlert = (data) =>
  request("/emergency-alerts", "POST", data);
export const updateEmergencyAlertStatus = (id, status) =>
  request(`/emergency-alerts/${id}/status`, "PATCH", { status });

// Handover Sharing
export const shareHandoverSummary = (id, data) =>
  request(`/handovers/${id}/share`, "PATCH", data);

// AI & Forecasting
export const generateAiHandoverDraft = (data) =>
  request("/ai/handover-draft", "POST", data);
export const getAdminAiInsights = () => request("/ai/admin-insights", "POST");
export const getBedOccupancyForecast = (days = 7) =>
  request(`/ai/bed-forecast${buildQuery({ days })}`);
export const getWaitTimeEstimate = () => request("/ai/wait-time-estimate");
