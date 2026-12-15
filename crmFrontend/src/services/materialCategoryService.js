
import api from "./api";

// Categories
export const getAllCategories = (params = {}) => {
  const query = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, value);
    }
  });

  const suffix = query.toString();

  return api(
    `/material-categories${suffix ? `?${suffix}` : ""}`
  );
};

export const createCategory = (categoryData) =>
  api("/material-categories", {
    method: "POST",
    body: JSON.stringify(categoryData),
  });

export const updateCategory = (id, categoryData) =>
  api(`/material-categories/${id}`, {
    method: "PUT",
    body: JSON.stringify(categoryData),
  });

export const updateCategoryStatus = (id, status) =>
  api(`/material-categories/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });

export const deleteCategory = (id) =>
  api(`/material-categories/${id}`, {
    method: "DELETE",
  });

// Subcategories
export const getSubcategories = (categoryId, params = {}) => {
  const query = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, value);
    }
  });

  const suffix = query.toString();

  return api(
    `/material-categories/${categoryId}/subcategories${suffix ? `?${suffix}` : ""}`
  );
};

export const createSubcategory = (categoryId, subcategoryData) =>
  api(`/material-categories/${categoryId}/subcategories`, {
    method: "POST",
    body: JSON.stringify(subcategoryData),
  });

export const updateSubcategory = (id, subcategoryData) =>
  api(`/material-categories/subcategories/${id}`, {
    method: "PUT",
    body: JSON.stringify(subcategoryData),
  });

export const updateSubcategoryStatus = (id, status) =>
  api(`/material-categories/subcategories/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });

export const deleteSubcategory = (id) =>
  api(`/material-categories/subcategories/${id}`, {
    method: "DELETE",
  });

// Measurement Configuration
export const getMeasurementConfigurationById = (id) =>
  api(`/material-categories/measurement-configurations/${id}`);

export const getMeasurementConfiguration = (subcategoryId, unit) =>
  api(`/material-categories/subcategories/${subcategoryId}/measurement-config${unit ? `?${new URLSearchParams({ unit })}` : ""}`);

export const saveMeasurementConfiguration = (subcategoryId, configData) =>
  api(`/material-categories/subcategories/${subcategoryId}/measurement-config`, {
    method: "POST",
    body: JSON.stringify(configData),
  });
