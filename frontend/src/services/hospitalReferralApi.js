import { apiRequest } from "./api";

export const BED_CATEGORIES = [
  "General Ward",
  "ICU",
  "Emergency",
  "Private Room",
  "Other",
];

export const REFERRAL_STATUSES = [
  "Pending",
  "Accepted",
  "Rejected",
  "Transfer In Progress",
  "Completed",
  "Cancelled",
];

const request = (path, method = "GET", body) =>
  apiRequest(path, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

export const getInternalBeds = () => request("/hospitals/internal/beds");

export const getHospitals = (includeInactive = false) =>
  request(`/hospitals${includeInactive ? "?includeInactive=true" : ""}`);

export const createHospital = (data) => request("/hospitals", "POST", data);

export const updateHospital = (id, data) =>
  request(`/hospitals/${id}`, "PUT", data);

export const toggleHospitalStatus = (id, isActive) =>
  request(`/hospitals/${id}/status`, "PATCH", { isActive });

export const deleteHospital = (id) => request(`/hospitals/${id}`, "DELETE");

export const upsertHospitalAvailability = (id, data) =>
  request(`/hospitals/${id}/availability`, "PUT", data);

export const smartBedSearch = (params = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, String(value));
    }
  });
  return request(`/hospitals/availability/smart-search?${query.toString()}`);
};

export const getReferralPatients = () => request("/referrals/patients");

export const getReferrals = (params = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, String(value));
    }
  });
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/referrals${suffix}`);
};

export const createReferral = (data) => request("/referrals", "POST", data);

export const updateReferralStatus = (id, data) =>
  request(`/referrals/${id}/status`, "PATCH", data);
