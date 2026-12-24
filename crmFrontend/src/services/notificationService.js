import api from "./api";

export const getNotifications = (unread = false) => api(`/notifications${unread ? "?unread=true" : ""}`);
export const readNotification = (id) => api(`/notifications/${id}/read`, { method: "PATCH" });
export const readAllNotifications = () => api("/notifications/read-all", { method: "PATCH" });
export const deleteNotification = (id) => api(`/notifications/${id}`, { method: "DELETE" });
