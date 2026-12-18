import api from "./api";

const endpoint = "/leads/import";

export const getLeadImportPermission = () => api(`${endpoint}/permission`);

export const uploadLeadWorkbook = (file) => {
  const body = new FormData();
  const mimeType = /\.xls$/i.test(file.name)
    ? "application/vnd.ms-excel"
    : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  body.append("file", file.slice(0, file.size, mimeType), file.name);
  return api(endpoint, { method: "POST", body });
};

export const downloadLeadTemplate = () =>
  api(`${endpoint}/template`, { responseType: "blob" });

export const getLeadImportHistory = (page, limit, signal) =>
  api(`${endpoint}/history?page=${page}&limit=${limit}`, { signal });
