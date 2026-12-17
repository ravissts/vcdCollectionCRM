
import api from "./api";

// Get all leads
export const getAllLeads = async () => {
  return await api("/leads");
};

export const getTeamLeads = () => api("/leads/team");

// Create new lead
export const createLead = async (leadData) => {
  return await api("/leads", {
    method: "POST",
    body: JSON.stringify(leadData),
  });
};

// Get single lead
export const getSingleLead = async (id) => {
  return await api(`/leads/${id}`);
};

export const getLeadActivities = (id, signal) =>
  api(`/leads/${id}/activities`, { signal });

export const getDrawerAssignees = (id, signal) =>
  api(`/leads/${id}/drawer/assignees`, { signal });

export const updateLeadFromDrawer = (id, changes) =>
  api(`/leads/${id}/drawer`, {
    method: "PUT",
    body: JSON.stringify(changes),
  });

// Update lead
export const updateLead = async (id, leadData) => {
  return await api(`/leads/${id}`, {
    method: "PUT",
    body: JSON.stringify(leadData),
  });
};

export const bulkAssignLeads = (leadIds, assigneeId) =>
  api("/leads/bulk-assignment", {
    method: "PUT",
    body: JSON.stringify({ leadIds, assigneeId }),
  });

// Delete lead
export const deleteLead = async (id) => {
  return await api(`/leads/${id}`, {
    method: "DELETE",
  });
};
