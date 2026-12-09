import api from "./api";

export const getAllRoles = () => api("/roles");

export const getRole = (id) => api(`/roles/${id}`);

export const createRole = (roleData) => api("/roles", {
  method: "POST",
  body: JSON.stringify(roleData),
});

export const updateRole = (id, roleData) => api(`/roles/${id}`, {
  method: "PUT",
  body: JSON.stringify(roleData),
});

export const updateRoleStatus = (id, isActive) => api(`/roles/${id}/status`, {
  method: "PATCH",
  body: JSON.stringify({ isActive }),
});
