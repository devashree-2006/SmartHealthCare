const API_BASE_URL = `${import.meta.env.VITE_API_URL || ""}/api`;

// Reusable API request function
export const apiRequest = async (endpoint, options = {}) => {
  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
    });

    const contentType = response.headers.get("content-type") || "";
    const data = contentType.includes("application/json")
      ? await response.json()
      : null;

    if (!response.ok) {
      throw new Error(data?.message || `Request failed (${response.status})`);
    }

    if (!data) {
      throw new Error(
        "Unexpected non-JSON response from API. Ensure CareSync backend is running on port 5000."
      );
    }

    return data;
  } catch (error) {
    console.error("API Error:", error.message);
    throw error;
  }
};
