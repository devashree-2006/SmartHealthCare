import { apiRequest } from "./api";

const request = (path, method = "GET", body) => apiRequest(path, {
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

export const getAdminDashboardStats = () => request("/admin/stats");
export const getBeds = () => request("/beds");
export const getStaff = () => request("/staff");
export const getBottleneckAlerts = () => request("/admin/alerts");
export const createManualAlert = (data) => request("/admin/alerts", "POST", data);
export const deleteManualAlert = (id) => request(`/admin/alerts/manual/${id}`, "DELETE");
export const addBed = (data) => request("/beds", "POST", data);
export const updateBed = (id, data) => request(`/beds/${id}`, "PUT", data);
export const deleteBed = (id) => request(`/beds/${id}`, "DELETE");
export const addStaff = (data) => request("/staff", "POST", data);
export const updateStaff = (id, data) => request(`/staff/${id}`, "PUT", data);
export const deleteStaff = (id) => request(`/staff/${id}`, "DELETE");
export const getActivityLogs = () => request("/activity-logs");

// Staff Task Management
export const getStaffTasks = (staffId) =>
  request(`/staff-tasks${staffId ? `?staffId=${encodeURIComponent(staffId)}` : ""}`);
export const createStaffTask = (data) => request("/staff-tasks", "POST", data);
export const updateStaffTask = (id, data) => request(`/staff-tasks/${id}`, "PUT", data);
export const deleteStaffTask = (id) => request(`/staff-tasks/${id}`, "DELETE");

// Admin Account Management
export const getAdminAccounts = () => request("/admin/accounts");
export const createAdminAccount = (data) => request("/admin/accounts", "POST", data);
export const updateAdminAccount = (id, data) => request(`/admin/accounts/${id}`, "PUT", data);
export const updateAdminAccountStatus = (id, isActive) =>
  request(`/admin/accounts/${id}/status`, "PATCH", { isActive });
export const resetAdminAccountPassword = (id, password) =>
  request(`/admin/accounts/${id}/password`, "PATCH", { password });

// Admin Doctor Management
export const getAdminDoctors = () => request("/admin/doctors");
export const createAdminDoctor = (data) => request("/admin/doctors", "POST", data);
export const updateAdminDoctor = (id, data) => request(`/admin/doctors/${id}`, "PUT", data);
export const updateAdminDoctorStatus = (id, isActive) =>
  request(`/admin/doctors/${id}/status`, "PATCH", { isActive });
