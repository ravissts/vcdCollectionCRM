import api from "./api";

export const getQuotationPermissions = () => api("/quotations/management-permissions");

export const getAllQuotations = (signal) => api("/quotations", { signal });
export const getQuotationById = (id, signal) => api(`/quotations/${id}`, { signal });
export const createQuotation = (data) => api("/quotations", { method: "POST", body: JSON.stringify(data) });
export const updateQuotation = (id, data) => api(`/quotations/${id}`, { method: "PUT", body: JSON.stringify(data) });
export const approveQuotation = (id, expectedVersion) => api(`/quotations/${id}/approve`, { method: "PATCH", body: JSON.stringify({ expectedVersion }) });
export const rejectQuotation = (id, expectedVersion, reason) => api(`/quotations/${id}/reject`, { method: "PATCH", body: JSON.stringify({ expectedVersion, reason }) });
export const deleteQuotation = (id, expectedVersion) => api(`/quotations/${id}`, { method: "DELETE", body: JSON.stringify({ expectedVersion }) });

export const downloadQuotationPdf = (id) => api(`/quotations/${id}/pdf`, { responseType: "blob" });
