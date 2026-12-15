const mongoose = require("mongoose");
const Material = require("../models/Material");
const Quotation = require("../models/Quotation");
const MaterialCategory = require("../models/MaterialCategory");
const MaterialSubcategory = require("../models/MaterialSubcategory");
const MeasurementConfiguration = require("../models/MeasurementConfiguration");
const { calculateMeasurement } = require("../services/materialMeasurement");
const { resolveMeasurementConfiguration } = require("../services/measurementConfigurationResolver");
const { unitNames, unitMeasurementConfiguration } = require("../services/unitMeasurementConfiguration");

async function prepareMeasurement(categoryName, subcategoryName, unit, values) {
  const category = await MaterialCategory.findOne({ categoryName });
  const subcategory = category && subcategoryName && await MaterialSubcategory.findOne({ categoryId: category._id, subcategoryName });
  const config = subcategory && await MeasurementConfiguration.findOne({ subcategoryId: subcategory._id });
  const resolved = resolveMeasurementConfiguration(config, unit);
  if (!resolved) { const error = new Error(`No active supported measurement configuration for unit ${unit || "(missing)"}.`); error.statusCode = 400; throw error; }
  const result = config ? { measurementConfiguration: config._id } : {};
  if (values !== undefined) {
    try {
      const measurement = calculateMeasurement(resolved, values);
      Object.assign(result, { measurementValues: measurement.values, calculatedMeasurement: measurement.result, measurementResultUnit: measurement.resultUnit });
    } catch (error) { error.statusCode = 400; throw error; }
  }
  return result;
}

function prepareDirectMeasurement(body) {
  const method = body.calculationMethod;
  const units = { AREA: ["Sq.ft", "Sq.m"], VOLUME: ["Cft", "Cu.m"], FIXED: ["Pcs", "Set", "Kg", "Ltr", "Box", "Roll", "Sheet", "Point", "Job"] };
  if (!Object.hasOwn(units, method)) throw new Error("Select a valid calculation method");
  if (!units[method].includes(body.unitOfMeasurement)) throw new Error("Select a billing unit for the calculation method");
  if (method === "FIXED") {
    if (typeof body.quantity !== "number" || !Number.isFinite(body.quantity) || body.quantity <= 0) throw new Error("Quantity must be a positive number");
    return { calculationMethod: method, length: undefined, width: undefined, height: undefined, dimensionUnit: undefined, measurementValues: { quantity: body.quantity }, calculatedMeasurement: body.quantity, measurementResultUnit: body.unitOfMeasurement, measurementConfiguration: undefined };
  }
  if (!["MM", "CM", "Inches", "Feet"].includes(body.dimensionUnit)) throw new Error("Select a valid dimension unit");
  const keys = method === "AREA" ? ["length", "width"] : ["length", "width", "height"];
  if (keys.some((key) => typeof body[key] !== "number" || !Number.isFinite(body[key]) || body[key] <= 0)) throw new Error("Dimensions must be positive numbers");
  const meters = { MM: 0.001, CM: 0.01, Inches: 0.0254, Feet: 0.3048 };
  const targetMeters = ["Sq.ft", "Cft"].includes(body.unitOfMeasurement) ? 0.3048 : 1;
  const factor = meters[body.dimensionUnit] / targetMeters;
  const result = keys.reduce((product, key) => product * (body[key] * factor), 1);
  if (!Number.isFinite(result) || result <= 0) throw new Error("Calculated measurement must be a positive finite number");
  return { calculationMethod: method, length: body.length, width: body.width, height: method === "VOLUME" ? body.height : undefined, dimensionUnit: body.dimensionUnit, measurementValues: Object.fromEntries(keys.map((key) => [key, body[key]])), calculatedMeasurement: result, measurementResultUnit: body.unitOfMeasurement, measurementConfiguration: undefined };
}

async function validateCategorySelection(categoryName, subcategoryName) {
  const category = await MaterialCategory.findOne({ categoryName, status: "Active" });
  if (!category) return "Select an active material category";
  if (subcategoryName && !(await MaterialSubcategory.exists({ categoryId: category._id, subcategoryName, status: "Active" }))) {
    return "Select an active subcategory belonging to the category";
  }
  return null;
}

const viewRoles = ["Admin", "Team Leader", "Sales Executive"];
const editableFields = [
  "materialName", "materialCategory", "materialSubcategory", "brandName",
  "manufacturer", "thickness", "length", "width", "height", "quantity", "calculationMethod", "dimensionUnit", "unitOfMeasurement",
  "purchasePrice", "sellingPrice", "profitMarkup", "gstRate", "materialStatus", "specifications", "measurementValues",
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
  if (req.body.calculationMethod === undefined && !unitNames.includes(req.body.unitOfMeasurement)) return sendError(res, 400, "Select a supported material unit");

  try {
    const selectionError = await validateCategorySelection(req.body.materialCategory, req.body.materialSubcategory);
    if (selectionError) return sendError(res, 400, selectionError);
    let measurement = {};
    if (req.body.calculationMethod !== undefined) {
      try { measurement = prepareDirectMeasurement(req.body); } catch (error) { return sendError(res, 400, error.message); }
    } else if (req.body.measurementValues !== undefined) {
      try { measurement = await prepareMeasurement(req.body.materialCategory, req.body.materialSubcategory, req.body.unitOfMeasurement, req.body.measurementValues); }
      catch (error) { if (error.statusCode === 400) return sendError(res, 400, error.message); throw error; }
    }
    const { sellingPrice, ...fields } = req.body;
    const material = new Material({ ...fields, ...measurement, createdBy: req.user.id });
    await material.save();
    return res.status(201).json({ success: true, message: "Material created successfully", data: material });
  } catch (error) {
    return sendMaterialError(res, error, "Unable to create material");
  }
}

async function getMaterialUnits(req, res) {
  if (!viewRoles.includes(req.user?.role)) return sendError(res, 403, "Access denied");
  return res.status(200).json({ success: true, data: unitNames, configurations: Object.fromEntries(unitNames.map((unit) => [unit, unitMeasurementConfiguration(unit)])) });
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
    const category = req.body.materialCategory ?? material.materialCategory;
    const subcategory = req.body.materialSubcategory ?? material.materialSubcategory;
    const selectionChanged = category !== material.materialCategory || (subcategory || "") !== (material.materialSubcategory || "");
    if (selectionChanged) {
      const selectionError = await validateCategorySelection(category, subcategory);
      if (selectionError) return sendError(res, 400, selectionError);
    }
    let measurement;
    const unitChanged = req.body.unitOfMeasurement !== undefined && req.body.unitOfMeasurement !== material.unitOfMeasurement;
    const directChanged = req.body.calculationMethod !== undefined || (material.calculationMethod && ["length", "width", "height", "quantity", "dimensionUnit", "unitOfMeasurement"].some((field) => req.body[field] !== undefined));
    if (unitChanged && !directChanged && !unitNames.includes(req.body.unitOfMeasurement)) return sendError(res, 400, "Select a supported material unit");
    if (directChanged) {
      try { measurement = prepareDirectMeasurement({ calculationMethod: material.calculationMethod, length: material.length, width: material.width, height: material.height, dimensionUnit: material.dimensionUnit, quantity: material.measurementValues?.get("quantity"), unitOfMeasurement: material.unitOfMeasurement, ...req.body }); } catch (error) { return sendError(res, 400, error.message); }
    } else if (req.body.measurementValues !== undefined) {
      try { measurement = await prepareMeasurement(category, subcategory, req.body.unitOfMeasurement ?? material.unitOfMeasurement, req.body.measurementValues); }
      catch (error) { if (error.statusCode === 400) return sendError(res, 400, error.message); throw error; }
    } else if (selectionChanged || unitChanged) {
      material.set("measurementConfiguration", undefined);
    }
    for (const field of Object.keys(req.body)) if (field !== "sellingPrice") material.set(field, req.body[field]);
    if (measurement) for (const [field, value] of Object.entries(measurement)) material.set(field, value);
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

async function deleteMaterial(req, res) {
  if (req.user?.role !== "Admin") return sendError(res, 403, "Admin access required");
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return sendError(res, 400, "Invalid material ID");
  try {
    const outcome = await Material.db.transaction(async (session) => {
      const material = await Material.findOneAndUpdate({ _id: req.params.id }, { $inc: { __v: 1 } }, { session, returnDocument: "after", timestamps: false });
      if (!material) return "missing";
      if (await Quotation.exists({ "items.materialId": material._id, isDeleted: { $ne: true } }).session(session)) { const error = new Error("Material referenced by quotation"); error.materialReferenced = true; throw error; }
      await Material.deleteOne({ _id: material._id }, { session });
      return "deleted";
    });
    if (outcome === "missing") return sendError(res, 404, "Material not found");
    return res.status(200).json({ success: true, message: "Material deleted successfully" });
  } catch (error) {
    if (error.materialReferenced) return res.status(409).json({ success: false, code: "MATERIAL_REFERENCED", message: "This material is referenced by a quotation and cannot be deleted. Deactivate it instead." });
    return sendMaterialError(res, error, "Unable to delete material");
  }
}

module.exports = { createMaterial, getMaterialUnits, getAllMaterials, getMaterialById, updateMaterial, updateMaterialStatus, deleteMaterial, prepareDirectMeasurement };
