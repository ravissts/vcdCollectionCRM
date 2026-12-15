import api from "./api";

export const getAllMaterials = (params = {}, signal) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") query.set(key, value);
  });
  const suffix = query.toString();
  return api(`/materials${suffix ? `?${suffix}` : ""}`, { signal });
};

export const getMaterialUnits = () => api("/materials/units");

export const getMaterialById = (id) => api(`/materials/${id}`);

export const createMaterial = (materialData) => api("/materials", {
  method: "POST", body: JSON.stringify(materialData),
});

export const updateMaterial = (id, materialData) => api(`/materials/${id}`, {
  method: "PUT", body: JSON.stringify(materialData),
});

export const updateMaterialStatus = (id, materialStatus) => api(`/materials/${id}/status`, {
  method: "PATCH", body: JSON.stringify({ materialStatus }),
});

export const deleteMaterial = (id) => api(`/materials/${id}`, { method: "DELETE" });
