
import api from "./api";

export const getFollowUpPermissions = () => api("/follow-ups/management-permissions");

// Get all follow-ups
export const getAllFollowUps = async () => {
  return await api("/follow-ups");
};

// Get single follow-up
export const getSingleFollowUp = async (id) => {
  return await api(`/follow-ups/${id}`);
};

// Create follow-up
export const createFollowUp = async (followUpData) => {
  return await api("/follow-ups", {
    method: "POST",
    body: JSON.stringify(followUpData),
  });
};

// Update follow-up
export const updateFollowUp = async (id, followUpData) => {
  return await api(`/follow-ups/${id}`, {
    method: "PUT",
    body: JSON.stringify(followUpData),
  });
};
