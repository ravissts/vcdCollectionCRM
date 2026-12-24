
import i18n from "../i18n";

const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const api = async (endpoint, { responseType, ...options } = {}) => {
  const token = sessionStorage.getItem("token");

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      ...(!(options.body instanceof FormData) && {
        "Content-Type": "application/json",
      }),
      "Accept-Language": i18n.resolvedLanguage || "en",
      ...(token && { Authorization: `Bearer ${token}` }),
      ...options.headers,
    },
  });

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const error = new Error(data?.message || "Something went wrong");
    error.data = data?.data;
    throw error;
  }

  return responseType === "blob" ? response.blob() : response.json();
};

export default api;
