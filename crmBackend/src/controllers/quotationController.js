const mongoose = require("mongoose");
const { calculateObjectSize } = require("bson");
const Quotation = require("../models/Quotation");
const Lead = require("../models/Lead");
const Material = require("../models/Material");
const User = require("../models/User");
const MaterialCategory = require("../models/MaterialCategory");
const MaterialSubcategory = require("../models/MaterialSubcategory");
const MeasurementConfiguration = require("../models/MeasurementConfiguration");
const { calculateMeasurement } = require("../services/materialMeasurement");
const { resolveMeasurementConfiguration } = require("../services/measurementConfigurationResolver");
const { calculateQuotation, calculateMaterialRate } = require("../services/quotationCalculations");
const { generateQuotationPdf } = require("../services/quotationPdf");
const { prepareDirectMeasurement } = require("./materialController");
const Notification = require("../models/Notification");
const { notifyQuotationRejected } = require("../services/notificationEvents");
const notificationEvents = require("../services/notificationEvents");

const roles = ["Admin", "Team Leader", "Sales Executive"];
const createFields = ["leadId", "items", "discountAmount", "additionalCharges", "salespersonRemarks"];
const itemFields = ["materialId", "quantity", "estimatedRate", "measurementValues", "calculationMethod", "dimensionUnit", "unitOfMeasurement"];

function sendError(res, status, message) {
  return res.status(status).json({ success: false, message });
}

function isAllowedObject(value, fields) {
  return value !== null && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).every((key) => fields.includes(key));
}

function handleError(res, error, fallback) {
  if (error.status === 400 || error.name === "ValidationError" || error.name === "CastError") {
    return sendError(res, 400, error.message);
  }
  if (error.code === 11000) return sendError(res, 409, "Quotation ID already exists");
  return sendError(res, 500, fallback);
}

async function assignedQuotations(user, id, includeTeam = false) {
  const match = { isDeleted: { $ne: true } };
  if (id) match._id = new mongoose.Types.ObjectId(id);
  return Quotation.aggregate([
    { $match: match },
    { $lookup: { from: Lead.collection.name, localField: "leadId", foreignField: "_id", as: "assignedLead" } },
    { $unwind: "$assignedLead" },
    ...(includeTeam ? [
      { $lookup: { from: User.collection.name, let: { assignee: "$assignedLead.assignedSalesPerson" }, pipeline: [{ $match: { role: "Sales Executive", teamLeader: new mongoose.Types.ObjectId(user.id), $expr: { $eq: ["$_id", "$$assignee"] } } }, { $project: { _id: 1 } }], as: "teamAssignee" } },
      { $match: { $or: [{ "assignedLead.assignedSalesPerson": new mongoose.Types.ObjectId(user.id) }, { "teamAssignee.0": { $exists: true } }] } },
    ] : [{ $match: { "assignedLead.assignedSalesPerson": new mongoose.Types.ObjectId(user.id) } }]),
    { $match: { $expr: { $eq: [{ $ifNull: ["$assignmentWorkspace", null] }, { $ifNull: ["$assignedLead.assignmentWorkspace", null] }] } } },
    { $lookup: { from: User.collection.name, localField: "createdBy", foreignField: "_id", pipeline: [{ $project: { name: 1, role: 1 } }], as: "creator" } },
    { $set: { leadId: { _id: "$assignedLead._id", leadNumber: "$assignedLead.leadNumber", customerName: "$assignedLead.customerName", assignedSalesPerson: "$assignedLead.assignedSalesPerson" }, createdBy: { $arrayElemAt: ["$creator", 0] } } },
    { $project: { assignedLead: 0, creator: 0, teamAssignee: 0 } },
    { $sort: { createdAt: -1 } },
  ]).readConcern("snapshot");
}

function canSalesEdit(quotation) {
  return quotation.everApproved === false && quotation.approvalStatus === "Pending" &&
    Array.isArray(quotation.approvalHistory) && quotation.approvalHistory.length === 0 &&
    quotation.approvedBy == null && quotation.approvedAt == null;
}

function serializeQuotation(quotation, user) {
  const raw = quotation.toObject ? quotation.toObject({ flattenMaps: true }) : quotation;
  const canEdit = user.role === "Sales Executive" ? canSalesEdit(raw) : user.role === "Admin" || String(raw.leadId?.assignedSalesPerson?._id ?? raw.leadId?.assignedSalesPerson ?? "") === String(user.id);
  return { ...raw, canEdit };
}

const measurementFormulas = { AREA: "length*width*quantity", LENGTH: "length*quantity", VOLUME: "length*width*height*quantity", QUANTITY: "quantity" };
function validatedMeasurement(config, values) {
  try {
    if (config?.isActive && config.calculationVersion !== 2 && measurementFormulas[config.measurementType] && (typeof config.formula !== "string" || config.formula.replace(/\s+/g, "").toLowerCase() !== measurementFormulas[config.measurementType])) throw new Error("The configured measurement formula is not supported.");
    const result = calculateMeasurement(config, values);
    if (result.result <= 0) throw new Error("Calculated quantity must be greater than zero.");
    return result;
  } catch (error) {
    error.status = 400;
    throw error;
  }
}

async function newItemSnapshot(material, input, session) {
  if (input.calculationMethod !== undefined) {
    const measurement = directItemMeasurement(input);
    return {
      materialId: material._id, materialName: material.materialName, materialCategory: material.materialCategory,
      brandName: material.brandName, specifications: material.specifications,
      ...measurement, estimatedRate: calculateMaterialRate(material.purchasePrice, material.profitMarkup ?? 0), gstRate: material.gstRate,
    };
  }
  const lean = (query) => session ? query.session(session).lean() : query.lean();
  const category = await lean(MaterialCategory.findOne({ categoryName: material.materialCategory }));
  const subcategory = category && material.materialSubcategory && await lean(MaterialSubcategory.findOne({ categoryId: category._id, subcategoryName: material.materialSubcategory }));
  const baseConfig = subcategory && await lean(MeasurementConfiguration.findOne({ subcategoryId: subcategory._id }));
  const config = resolveMeasurementConfiguration(baseConfig, material.unitOfMeasurement);
  if (!config) { const error = new Error(`No active measurement configuration for material unit ${material.unitOfMeasurement || "(missing)"}.`); error.status = 400; throw error; }
  const measurement = validatedMeasurement(config, input.measurementValues);
  return {
    materialId: material._id, materialName: material.materialName, materialCategory: material.materialCategory,
    brandName: material.brandName, specifications: material.specifications, unitOfMeasurement: material.unitOfMeasurement,
    quantity: measurement.result, measurementValues: measurement.values,
    measurementSnapshot: { measurementType: config.measurementType, fields: config.fields, formula: config.formula, resultUnit: config.resultUnit, isActive: true, ...(config.calculationVersion === 2 ? { calculationVersion: 2, operands: config.operands } : {}) },
    estimatedRate: calculateMaterialRate(material.purchasePrice, material.profitMarkup ?? 0), gstRate: material.gstRate,
  };
}

function directItemMeasurement(input) {
  try {
    const values = input.measurementValues;
    if (!values || typeof values !== "object" || Array.isArray(values)) throw new Error("Measurement values are required");
    const result = prepareDirectMeasurement({ ...values, calculationMethod: input.calculationMethod, dimensionUnit: input.dimensionUnit, unitOfMeasurement: input.unitOfMeasurement });
    const requiredQuantity = input.calculationMethod === "FIXED" ? 1 : (values.requiredQuantity === undefined ? 1 : values.requiredQuantity);
    if (typeof requiredQuantity !== "number" || !Number.isFinite(requiredQuantity) || requiredQuantity <= 0) throw new Error("Required quantity must be a positive number");
    const total = result.calculatedMeasurement * requiredQuantity;
    if (!Number.isFinite(total) || total <= 0) throw new Error("Calculated total must be a positive finite number");
    return { unitOfMeasurement: input.unitOfMeasurement, quantity: total, measurementValues: { ...result.measurementValues, ...(input.calculationMethod === "FIXED" ? {} : { requiredQuantity }) }, measurementSnapshot: { calculationVersion: 3, calculationMethod: input.calculationMethod, dimensionUnit: result.dimensionUnit, resultUnit: input.unitOfMeasurement } };
  } catch (error) { error.status = 400; throw error; }
}

async function createQuotation(req, res) {
  if (!roles.includes(req.user?.role)) return sendError(res, 403, "Access denied");
  if (!isAllowedObject(req.body, createFields) || !Array.isArray(req.body.items) || !req.body.items.length ||
      req.body.items.some((item) => !isAllowedObject(item, itemFields))) {
    return sendError(res, 400, "Submit a lead and material items with permitted fields only");
  }
  if (!mongoose.isObjectIdOrHexString(req.body.leadId) || req.body.items.some((item) => !mongoose.isObjectIdOrHexString(item.materialId))) {
    return sendError(res, 400, "Invalid lead or material ID");
  }
  if (req.body.salespersonRemarks !== undefined && typeof req.body.salespersonRemarks !== "string") {
    return sendError(res, 400, "Salesperson remarks must be a string");
  }

  try {
    const ids = [...new Set(req.body.items.map((item) => String(item.materialId).toLowerCase()))];
    const materials = await Material.find({ _id: { $in: ids }, materialStatus: "Active" }).lean();
    const byId = new Map(materials.map((material) => [String(material._id), material]));
    if (ids.some((id) => !byId.has(id))) return sendError(res, 400, "One or more materials are inactive or unavailable");
    if (req.body.items.some((item) => item.calculationMethod === undefined) && materials.some((material) => material.gstRate == null)) return sendError(res, 400, "GST rate is missing for one or more materials");

    const items = await Promise.all(req.body.items.map((item) => newItemSnapshot(byId.get(String(item.materialId).toLowerCase()), item)));
    const sectionGst = items.every((item) => item.measurementSnapshot?.calculationVersion === 3);
    if (sectionGst) for (const item of items) { item.gstRate = 18; item.measurementSnapshot.sectionGst = true; }
    const totals = calculateQuotation(items, req.body.discountAmount === undefined ? 0 : req.body.discountAmount, req.body.additionalCharges === undefined ? 0 : req.body.additionalCharges, { sectionGst });
    await notificationEvents.ensureNotificationIndexes();
    const quotation = await Quotation.db.transaction(async (session) => {
      for (const id of ids.sort()) {
        const locked = await Material.updateOne({ _id: id, materialStatus: "Active" }, { $inc: { __v: 1 } }, { session, timestamps: false });
        if (!locked.matchedCount) workflowError(400, "One or more materials are inactive or unavailable");
      }
      const lead = await Lead.findOneAndUpdate(
        { _id: req.body.leadId, ...(req.user.role === "Admin" ? {} : { assignedSalesPerson: req.user.id }) },
        { $inc: { __v: 1 } },
        { session, timestamps: false, returnDocument: "after" }
      ).lean();
      if (!lead) workflowError(404, "Lead not found or access denied");
      const document = new Quotation({
        leadId: lead._id,
        assignmentWorkspace: lead.assignmentWorkspace || null,
        customerName: lead.customerName,
        projectType: lead.projectType,
        requirement: lead.requirementDescription,
        estimatedArea: lead.requirements?.areaSqFt,
        ...totals,
        salespersonRemarks: req.body.salespersonRemarks,
        createdBy: req.user.id,
      });
      await document.save({ session });
      await notificationEvents.notifyAdminsInTransaction([{ eventKey: `quotation-submitted:${document._id}`, title: "Quotation Submitted", message: `Quotation ${document.quotationId} submitted.`, recordType: "quotation", recordId: document._id, recordNumber: document.quotationId || "" }], session);
      return document;
    });
    return res.status(201).json({ success: true, message: "Quotation created successfully", data: quotation });
  } catch (error) {
    return workflowResponse(res, error, "Unable to create quotation");
  }
}

async function getAllQuotations(req, res) {
  if (!roles.includes(req.user?.role)) return sendError(res, 403, "Access denied");
  try {
    const quotations = req.user.role !== "Admin" ? await assignedQuotations(req.user, null, req.teamQuotationReview) : await Quotation.find({ isDeleted: { $ne: true } })
      .populate("createdBy", "name role")
      .populate("leadId", "leadNumber customerName assignedSalesPerson")
      .sort({ createdAt: -1 }).lean();
    return res.status(200).json({ success: true, totalQuotations: quotations.length, data: quotations.map((quotation) => serializeQuotation(quotation, req.user)) });
  } catch (error) {
    return handleError(res, error, "Unable to fetch quotations");
  }
}

async function getQuotationById(req, res) {
  if (!roles.includes(req.user?.role)) return sendError(res, 403, "Access denied");
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return sendError(res, 400, "Invalid quotation ID");
  try {
    const quotation = req.user.role !== "Admin" ? (await assignedQuotations(req.user, req.params.id, req.teamQuotationReview))[0] : await Quotation.findOne({ _id: req.params.id, isDeleted: { $ne: true } })
      .populate("createdBy", "name role")
      .populate("leadId", "leadNumber customerName assignedSalesPerson").lean();
    if (!quotation) return sendError(res, 404, "Quotation not found or access denied");
    const data = serializeQuotation(quotation, req.user);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return handleError(res, error, "Unable to fetch quotation");
  }
}

async function downloadQuotationPdf(req, res) {
  if (!roles.includes(req.user?.role)) return sendError(res, 403, "Access denied");
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return sendError(res, 400, "Invalid quotation ID");
  try {
    const quotation = req.user.role === "Admin"
      ? await Quotation.findOne({ _id: req.params.id, isDeleted: { $ne: true } }).lean()
      : (await assignedQuotations(req.user, req.params.id, req.teamQuotationReview))[0];
    if (!quotation) return sendError(res, 404, "Quotation not found or access denied");
    if (quotation.approvalStatus !== "Approved") return sendError(res, 400, "Only approved quotations can be downloaded");
    const pdf = await generateQuotationPdf(quotation, req.headers?.["accept-language"]);
    res.set("Content-Type", "application/pdf");
    res.set("Content-Disposition", 'attachment; filename="quotation.pdf"');
    return res.send(pdf);
  } catch (error) {
    return handleError(res, error, "Unable to generate quotation PDF");
  }
}

function workflowError(status, message) {
  const error = new Error(message);
  error.workflowStatus = status;
  throw error;
}

function workflowResponse(res, error, fallback = "Unable to update quotation") {
  if (error.workflowStatus) return sendError(res, error.workflowStatus, error.message);
  return handleError(res, error, fallback);
}

function versionFilter(version) {
  return version === 0 ? { $or: [{ __v: 0 }, { __v: { $exists: false } }] } : { __v: version };
}

async function withQuotation(req, operation, teamReview = false) {
  return Quotation.db.transaction(async (session) => {
    const current = await Quotation.findOne({ _id: req.params.id, isDeleted: { $ne: true } }).session(session).lean();
    if (!current) workflowError(404, "Quotation not found or access denied");
    if (req.user.role !== "Admin") {
      let assignee = req.user.id;
      if (teamReview && req.teamQuotationReview && req.user.role === "Team Leader") {
        const lead = await Lead.findOne({ _id: current.leadId, assignmentWorkspace: current.assignmentWorkspace || null }).select("assignedSalesPerson").session(session).lean();
        if (!lead?.assignedSalesPerson) workflowError(404, "Quotation not found or access denied");
        assignee = lead.assignedSalesPerson;
        if (String(assignee) !== String(req.user.id)) {
          const member = await User.findOneAndUpdate({ _id: assignee, role: "Sales Executive", teamLeader: req.user.id }, { $inc: { __v: 1 } }, { session, timestamps: false }).select("_id").lean();
          if (!member) workflowError(404, "Quotation not found or access denied");
        }
      }
      const result = await Lead.updateOne(
        { _id: current.leadId, assignedSalesPerson: assignee, assignmentWorkspace: current.assignmentWorkspace || null },
        { $inc: { __v: 1 } },
        { session, timestamps: false }
      );
      if (!result.matchedCount) workflowError(404, "Quotation not found or access denied");
    }
    if ((current.__v ?? 0) !== req.body.expectedVersion) workflowError(409, "Quotation changed; reload and try again");
    return operation(current, session);
  });
}

function validWorkflowRequest(req, res) {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return sendError(res, 400, "Invalid quotation ID");
  if (!Number.isSafeInteger(req.body?.expectedVersion) || req.body.expectedVersion < 0) return sendError(res, 400, "Expected quotation version is required");
  return null;
}

async function updateQuotation(req, res) {
  if (!roles.includes(req.user?.role)) return sendError(res, 403, "Access denied");
  const invalid = validWorkflowRequest(req, res);
  if (invalid) return invalid;
  const allowed = ["expectedVersion", "items", "discountAmount", "additionalCharges", "salespersonRemarks"];
  if (!isAllowedObject(req.body, allowed) || !Array.isArray(req.body.items) || !req.body.items.length ||
      req.body.items.some((item) => !isAllowedObject(item, ["itemId", ...itemFields]))) {
    return sendError(res, 400, "Submit only editable quotation fields");
  }
  if (req.body.salespersonRemarks !== undefined && typeof req.body.salespersonRemarks !== "string") return sendError(res, 400, "Salesperson remarks must be a string");

  try {
    const result = await withQuotation(req, async (current, session) => {
      if (req.user.role === "Sales Executive" && !canSalesEdit(current)) workflowError(403, "Quotation approval history must be reviewed before editing");
      const existing = new Map(current.items.map((item) => [String(item._id), item]));
      const seen = new Set();
      const items = [];
      for (const input of req.body.items) {
        if (input.itemId) {
          const key = String(input.itemId);
          const previous = existing.get(key);
          if (!previous || seen.has(key) || (input.materialId && String(input.materialId) !== String(previous.materialId))) workflowError(400, "Invalid quotation item");
          seen.add(key);
          if (input.calculationMethod !== undefined) {
            items.push({ ...previous, ...directItemMeasurement(input) });
          } else if (previous.measurementSnapshot?.calculationVersion === 3) {
            workflowError(400, "Calculation method and measurement values are required");
          } else if (previous.measurementSnapshot) {
            const measurement = validatedMeasurement(previous.measurementSnapshot, input.measurementValues ?? previous.measurementValues);
            items.push({ ...previous, quantity: measurement.result, measurementValues: measurement.values });
          } else {
            if (input.measurementValues !== undefined) workflowError(400, "Legacy quotation items cannot accept measurement values");
            items.push({ ...previous, quantity: input.quantity });
          }
        } else {
          if (!mongoose.isObjectIdOrHexString(input.materialId)) workflowError(400, "Invalid material ID");
          const material = await Material.findOne({ _id: input.materialId, materialStatus: "Active" }).session(session).lean();
          if (!material || (material.gstRate == null && !current.items.every((item) => item.measurementSnapshot?.sectionGst))) workflowError(400, "Material is inactive, unavailable, or missing GST");
          const locked = await Material.updateOne({ _id: material._id, materialStatus: "Active" }, { $inc: { __v: 1 } }, { session, timestamps: false });
          if (!locked.matchedCount) workflowError(400, "Material is inactive or unavailable");
          items.push(await newItemSnapshot(material, input, session));
        }
      }
      const sectionGst = current.items.length > 0 && current.items.every((item) => item.measurementSnapshot?.sectionGst);
      if (sectionGst) for (const item of items) { item.gstRate = 18; if (item.measurementSnapshot) item.measurementSnapshot.sectionGst = true; }
      const totals = calculateQuotation(items, req.body.discountAmount === undefined ? current.discountAmount : req.body.discountAmount, req.body.additionalCharges === undefined ? current.additionalCharges : req.body.additionalCharges, { sectionGst });
      const changes = { ...totals, salespersonRemarks: req.body.salespersonRemarks === undefined ? current.salespersonRemarks : req.body.salespersonRemarks };
      if (current.approvalStatus === "Approved") Object.assign(changes, { approvalStatus: "Pending", everApproved: true, approvedBy: null, approvedAt: null });
      const filter = { _id: current._id, isDeleted: { $ne: true }, ...versionFilter(req.body.expectedVersion) };
      if (req.user.role === "Sales Executive") { filter.everApproved = false; filter.approvalStatus = { $ne: "Approved" }; }
      const updated = await Quotation.findOneAndUpdate(filter, { $set: changes, $inc: { __v: 1 } }, { session, returnDocument: "after", runValidators: true });
      if (!updated) workflowError(409, "Quotation changed; reload and try again");
      return updated;
    });
    return res.status(200).json({ success: true, message: "Quotation updated successfully", data: result });
  } catch (error) { return workflowResponse(res, error); }
}

async function approveQuotation(req, res) {
  if (!["Admin", "Team Leader"].includes(req.user?.role)) return sendError(res, 403, "Access denied");
  const invalid = validWorkflowRequest(req, res);
  if (invalid) return invalid;
  if (!isAllowedObject(req.body, ["expectedVersion"])) return sendError(res, 400, "Submit only expectedVersion");
  try {
    await notificationEvents.ensureNotificationIndexes();
    const result = await withQuotation(req, async (current, session) => {
      if (current.approvalStatus === "Approved") workflowError(409, "Quotation is already approved");
      const user = await User.findOne({ _id: req.user.id, isActive: true }).select("name").session(session).lean();
      if (!user) workflowError(403, "Account is inactive or unavailable");
      const approvedAt = new Date();
      const approval = { approver: user._id, approverName: user.name, approvedAt, status: "Approved" };
      if (calculateObjectSize(current) + calculateObjectSize(approval) + 1024 > 14 * 1024 * 1024) workflowError(409, "Approval history is too large; administrator review required");
      const updated = await Quotation.findOneAndUpdate(
        { _id: current._id, isDeleted: { $ne: true }, approvalStatus: { $ne: "Approved" }, ...versionFilter(req.body.expectedVersion) },
        { $set: { approvalStatus: "Approved", everApproved: true, approvedBy: user._id, approvedAt }, $push: { approvalHistory: approval }, $inc: { __v: 1 } },
        { session, returnDocument: "after", runValidators: true }
      );
      if (!updated) workflowError(409, "Quotation changed; reload and try again");
      const event = { eventKey: `quotation-approved:${current._id}:${req.body.expectedVersion}`, title: "Quotation Approved", message: `Quotation ${current.quotationId || ""} approved.`, recordType: "quotation", recordId: current._id, recordNumber: current.quotationId || "" };
      await notificationEvents.notifyAdminsInTransaction([event], session);
      await notificationEvents.notifySalesExecutiveInTransaction([event], current.createdBy, session);
      return updated;
    }, true);
    return res.status(200).json({ success: true, message: "Quotation approved successfully", data: result });
  } catch (error) { return workflowResponse(res, error); }
}

async function rejectQuotation(req, res) {
  if (!["Admin", "Team Leader"].includes(req.user?.role)) return sendError(res, 403, "Access denied");
  const invalid = validWorkflowRequest(req, res);
  if (invalid) return invalid;
  if (!isAllowedObject(req.body, ["expectedVersion", "reason"]) || typeof req.body.reason !== "string" || !req.body.reason.trim() || req.body.reason.trim().length > 2000) return sendError(res, 400, "Enter a rejection reason (up to 2000 characters)");
  try {
    await Notification.init();
    const result = await withQuotation(req, async (current, session) => {
      if (current.approvalStatus !== "Pending") workflowError(409, "Only pending quotations can be rejected");
      const updated = await Quotation.findOneAndUpdate(
        { _id: current._id, isDeleted: { $ne: true }, approvalStatus: "Pending", ...versionFilter(req.body.expectedVersion) },
        { $set: { approvalStatus: "Rejected", rejectionReason: req.body.reason.trim(), rejectedBy: req.user.id, rejectedAt: new Date() }, $inc: { __v: 1 } },
        { session, returnDocument: "after", runValidators: true }
      );
      if (!updated) workflowError(409, "Quotation changed; reload and try again");
      await notifyQuotationRejected({ eventKey: `quotation-rejected:${current._id}:${req.body.expectedVersion}`, title: "Quotation Rejected", message: `Quotation rejected: ${req.body.reason.trim()}`, recordType: "quotation", recordId: current._id, recordNumber: current.quotationId || "" }, current.createdBy, session);
      return updated;
    }, true);
    return res.status(200).json({ success: true, message: "Quotation rejected successfully", data: result });
  } catch (error) { return workflowResponse(res, error); }
}

async function deleteQuotation(req, res) {
  if (req.user?.role !== "Admin") return sendError(res, 403, "Access denied");
  const invalid = validWorkflowRequest(req, res);
  if (invalid) return invalid;
  if (!isAllowedObject(req.body, ["expectedVersion"])) return sendError(res, 400, "Submit only expectedVersion");
  try {
    const result = await withQuotation(req, async (current, session) => {
      const updated = await Quotation.findOneAndUpdate(
        { _id: current._id, isDeleted: { $ne: true }, ...versionFilter(req.body.expectedVersion) },
        { $set: { isDeleted: true, deletedAt: new Date(), deletedBy: req.user.id }, $inc: { __v: 1 } },
        { session, returnDocument: "after", runValidators: true }
      );
      if (!updated) workflowError(409, "Quotation changed; reload and try again");
      return updated;
    });
    return res.status(200).json({ success: true, message: "Quotation deleted successfully", data: { _id: result._id } });
  } catch (error) { return workflowResponse(res, error); }
}

module.exports = { createQuotation, getAllQuotations, getQuotationById, downloadQuotationPdf, updateQuotation, approveQuotation, rejectQuotation, deleteQuotation };
