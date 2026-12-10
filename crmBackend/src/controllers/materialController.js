const mongoose = require("mongoose");
const Material = require("../models/Material");

const viewRoles = ["Admin", "Team Leader", "Sales Executive"];
const editableFields = [
  "materialName", "materialCategory", "materialSubcategory", "brandName",
  "manufacturer", "thickness", "length", "width", "unitOfMeasurement",
  "purchasePrice", "sellingPrice", "gstRate", "materialStatus", "specifications",
];

function sendError(res, status, message) {
  return res.status(status).json({ success: false, message });
}

function sendMaterialError(res, error, fallback) {
  if (error.name === "ValidationError" || error.name === "CastError") {
    return sendError(res, 400, error.message);
  }
  if (error.code === 11000) return sendError(res, 409, "Material already exists");
  return sendError(res, 500, fallback);
}

function validBody(body, allowedFields) {
  return body !== null && typeof body === "object" && !Array.isArray(body) &&
    Object.keys(body).every((field) => allowedFields.includes(field));
}

async function createMaterial(req, res) {
  if (req.user?.role !== "Admin") return sendError(res, 403, "Admin access required");
  if (!validBody(req.body, editableFields)) return sendError(res, 400, "Submit only editable material fields");

  try {
    const material = new Material({ ...req.body, createdBy: req.user.id });
    await material.save();
    return res.status(201).json({ success: true, message: "Material created successfully", data: material });
  } catch (error) {
    return sendMaterialError(res, error, "Unable to create material");
  }
}

async function getAllMaterials(req, res) {
  if (!viewRoles.includes(req.user?.role)) return sendError(res, 403, "Access denied");
  const { search, category, subcategory, status } = req.query;
  if ([search, category, subcategory, status].some((value) => value !== undefined && typeof value !== "string")) {
    return sendError(res, 400, "Search and filters must be strings");
  }

  try {
    const filter = {};
    if (search?.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { materialName: { $regex: escaped, $options: "i" } },
        { materialId: { $regex: escaped, $options: "i" } },
      ];
    }
    if (category) filter.materialCategory = category;
    if (subcategory) filter.materialSubcategory = subcategory;
    if (status) filter.materialStatus = status;

    const materials = await Material.find(filter).sort({ createdAt: -1 });
    return res.status(200).json({ success: true, totalMaterials: materials.length, data: materials });
  } catch (error) {
    return sendMaterialError(res, error, "Unable to fetch materials");
  }
}

async function getMaterialById(req, res) {
  if (!viewRoles.includes(req.user?.role)) return sendError(res, 403, "Access denied");
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return sendError(res, 400, "Invalid material ID");

  try {
    const material = await Material.findById(req.params.id);
    if (!material) return sendError(res, 404, "Material not found");
    return res.status(200).json({ success: true, data: material });
  } catch (error) {
    return sendMaterialError(res, error, "Unable to fetch material");
  }
}

async function updateMaterial(req, res) {
  if (req.user?.role !== "Admin") return sendError(res, 403, "Admin access required");
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return sendError(res, 400, "Invalid material ID");
  if (!validBody(req.body, editableFields)) return sendError(res, 400, "Submit only editable material fields");

  try {
    const material = await Material.findById(req.params.id);
    if (!material) return sendError(res, 404, "Material not found");
    for (const field of Object.keys(req.body)) material.set(field, req.body[field]);
    await material.save();
    return res.status(200).json({ success: true, message: "Material updated successfully", data: material });
  } catch (error) {
    return sendMaterialError(res, error, "Unable to update material");
  }
}

async function updateMaterialStatus(req, res) {
  if (req.user?.role !== "Admin") return sendError(res, 403, "Admin access required");
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return sendError(res, 400, "Invalid material ID");
  if (!validBody(req.body, ["materialStatus"]) || !["Active", "Inactive"].includes(req.body.materialStatus)) {
    return sendError(res, 400, "Submit materialStatus as Active or Inactive");
  }

  try {
    const material = await Material.findById(req.params.id);
    if (!material) return sendError(res, 404, "Material not found");
    material.materialStatus = req.body.materialStatus;
    await material.save();
    return res.status(200).json({ success: true, message: "Material status updated successfully", data: material });
  } catch (error) {
    return sendMaterialError(res, error, "Unable to update material status");
  }
}

module.exports = { createMaterial, getAllMaterials, getMaterialById, updateMaterial, updateMaterialStatus };
