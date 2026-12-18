
import api from "./api";

export const getUserManagementPermissions = () => api("/users/management-permissions");

// Get All Users
export const getAllUsers = async () => {
  return await api("/users");
};

// Get Single User
export const getSingleUser = async (id) => {
  return await api(`/users/${id}`);
};

// Create User
export const createUser = async (userData) => {
  return await api("/users", {
    method: "POST",
    body: JSON.stringify(userData),
  });
};

// Update User
export const updateUser = async (id, userData) => {
  return await api(`/users/${id}`, {
    method: "PUT",
    body: JSON.stringify(userData),
  });
};

// Delete User
export const deleteUser = async (id) => {
  return await api(`/users/${id}`, {
    method: "DELETE",
  });
};

// Update User Status
export const updateUserStatus = async (id, isActive) => {
  return await api(`/users/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });
};

// Get active users eligible for lead assignment
export const getLeadAssignees = async () => {
  const response = await getAllUsers();

  return {
    ...response,
    data: (response.data || []).filter(
      (user) => user.isActive && ["Team Leader", "Sales Executive"].includes(user.role)
    ),
  };
};
