import api from "./api";

export const getViewPermissions = () => api("/view-permissions");
export const getDashboardLeads = () => api("/dashboard/leads");
export const getDashboardTeamLeads = () => api("/dashboard/leads/team");
export const getDashboardTeamMember = (id, signal) => api(`/dashboard/leads/team/${encodeURIComponent(id)}`, { signal });
export const getDashboardUsers = () => api("/dashboard/users");
export const getDashboardQuotations = () => api("/dashboard/quotations");
export const getReportLeads = () => api("/reports/leads");
export const getReportUsers = () => api("/reports/users");
export const getSalespersonReportDetail = (id, signal) => api(`/reports/salespeople/${encodeURIComponent(id)}`, { signal });
