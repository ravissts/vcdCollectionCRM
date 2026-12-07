
import api from "./api";

// Get all leads
export const getAllLeads = async () => {
  return await api("/leads");
};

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
