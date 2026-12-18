
const mongoose = require("mongoose");
const Lead = require("../models/Lead");
const User = require("../models/User");
const Role = require("../models/Role");
const LeadActivity = require("../models/LeadActivity");
const LeadWorkspaceArchive = require("../models/LeadWorkspaceArchive");
const Quotation = require("../models/Quotation");
const { presentLead, validDescriptionTranslations } = require("../services/leadDescriptionLanguage");
const notificationEvents = require("../services/notificationEvents");
const { loadAssignmentAccess, assignmentPermission, assignmentChangePermission, assignmentScope } = require("../services/leadAssignmentPermissions");
const { leadVisibilityFilter } = require("../services/leadVisibility");

const projectTypes = new Set([
  "Residential Interior Design",
  "Commercial Interior Design",
  "Wooden & Modular Furniture Work",
]);
const propertyTypes = Lead.schema.path("propertyType").enumValues;

function validateRequirements(requirements) {
  if (requirements === undefined) return;

  if (
    requirements === null ||
    typeof requirements !== "object" ||
    Array.isArray(requirements)
  ) {
    return "Invalid lead requirements";
  }

  for (const [key, value] of Object.entries(requirements)) {
    if (key === "workSelections") {
      if (!value || typeof value !== "object" || Array.isArray(value) ||
          Object.entries(value).some(([name, selected]) =>
            name.includes(".") || name.startsWith("$") ||
            Lead.schema.path(`requirements.workSelections.${name}`)?.instance !== "Boolean" ||
            typeof selected !== "boolean")) {
        return "Invalid requirement work selections";
      }
      continue;
    }
    const field = !key.includes(".") && !key.startsWith("$") && Lead.schema.path(`requirements.${key}`);
    if (!field) return "Invalid lead requirement field";

    if (field.instance === "Boolean" && typeof value !== "boolean") {
      return `${key} must be Yes or No`;
    }
    if (field.instance === "Number" && value !== null &&
        (!Number.isFinite(value) || value < 0 ||
          (!["areaSqFt", "customerBudget"].includes(key) && !Number.isInteger(value)))) {
      return `Invalid number for ${key}`;
    }
    if (field.instance === "String") {
      if (field.enumValues.length) {
        if (value !== null && !field.enumValues.includes(value)) return `Invalid option for ${key}`;
      } else if (typeof value !== "string") {
        return `${key} must be text`;
      }
    }
  }

  const { expectedCompletionDate } = requirements;
  if (expectedCompletionDate == null) return;

  if (
    typeof expectedCompletionDate === "string" &&
    /^[1-9]\d{3}-\d{2}-\d{2}$/.test(expectedCompletionDate)
  ) {
    const date = new Date(expectedCompletionDate);

    if (
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === expectedCompletionDate
    ) {
      return;
    }
  }

  return "Expected Completion Date must be a valid YYYY-MM-DD date with a year from 1000 to 9999";
}

function validOptionalLeadDate(value) {
  if (value === undefined || value === null || value === "") return true;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2}))?$/.test(value)) return false;
  const calendarDate = value.slice(0, 10);
  const parsed = new Date(`${calendarDate}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === calendarDate && Number.isFinite(Date.parse(value));
}

// Sales Executive allowed update fields
const DRAWER_UPDATE_FIELDS = ["expectedStartDate", "leadStatus", "remarks"];
const SALES_EXECUTIVE_FIELDS = ["requirements", "propertyType", "projectType", ...DRAWER_UPDATE_FIELDS];
const editableLeadStatuses = new Set(["Pending", "Won", "Lost", "Closed"]);
const salesEditableLeadStatuses = new Set([...editableLeadStatuses, "Follow-up"]);
const terminalLeadStatuses = new Set(["Won", "Lost", "Closed", "Converted"]);
const legacyWorkingStatuses = new Set(["New", "Assigned", "Contacted", "Interested", "Confirmed", "In Progress", "Requirement Collected", "Site Visit Scheduled", "Site Visit Completed", "Estimation in Progress", "Quotation Prepared", "Under Verification", "Approved", "Negotiation", "Follow-up", "On Hold"]);

class LeadRequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendLeadError(res, error, fallback = error.message) {
  const expected = error instanceof LeadRequestError;
  return res.status(expected ? error.status : 500).json({
    success: false,
    message: expected ? error.message : fallback,
  });
}

const eligibleAssigneeFilter = {
  isActive: true,
  role: { $in: ["Team Leader", "Sales Executive"] },
};

function activeAssignee(id, session) {
  return User.findOne({ ...eligibleAssigneeFilter, _id: id })
    .select("name email role").session(session).lean();
}

async function validateAssignee(id, session) {
  if (id == null || id === "") return;
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw new LeadRequestError(400, "Invalid Assigned Sales Person ID");
  }
  if (!await activeAssignee(id, session)) {
    throw new LeadRequestError(400, "Select an active Team Leader or Sales Executive");
  }
}

async function createLeadWithActivity(data, actorId) {
  await notificationEvents.ensureNotificationIndexes();
  for (let attempt = 0; ; attempt++) {
    try {
      return await Lead.db.transaction(async (session) => {
        await validateAssignee(data.assignedSalesPerson, session);
        const duplicateMobile = await Lead.exists({ mobileNumber: data.mobileNumber }).session(session);
        if (duplicateMobile) throw new LeadRequestError(409, "Mobile number already exists");
        if (data.emailAddress) {
          const escapedEmail = data.emailAddress.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          const duplicateEmail = await Lead.exists({ emailAddress: { $regex: `^\\s*${escapedEmail}\\s*$`, $options: "i" } }).session(session);
          if (duplicateEmail) throw new LeadRequestError(409, "Email address already exists");
        }
        const latest = await Lead.findOne({ leadNumber: /^LD-[0-9]+$/ })
          .select("leadNumber")
          .sort({ leadNumber: -1 })
          .collation({ locale: "en", numericOrdering: true })
          .session(session)
          .lean();
        const nextNumber = latest ? Number(latest.leadNumber.slice(3)) + 1 : 1;
        const leadNumber = `LD-${String(nextNumber).padStart(5, "0")}`;
        const assignmentWorkspace = new mongoose.Types.ObjectId();
        const [lead] = await Lead.create([{ ...data, assignmentWorkspace, leadStatus: data.assignedSalesPerson ? "Assigned" : "New", leadNumber }], { session });
        await LeadActivity.create([{
          leadId: lead._id,
          assignmentWorkspace,
          performedBy: actorId,
          action: "LEAD_CREATED",
          description: "Lead created successfully",
        }], { session });
        const events = [{ eventKey: `lead-created:${lead._id}`, title: "New Lead Created", message: `New lead ${lead.customerName} created.`, recordType: "lead", recordId: lead._id, recordNumber: lead.leadNumber }];
        if (lead.assignedSalesPerson) {
          const [assignmentActivity] = await LeadActivity.create([{ leadId: lead._id, assignmentWorkspace, performedBy: actorId, action: "LEAD_ASSIGNED", changes: [assignmentChange(null, lead.assignedSalesPerson)], description: "Lead assigned at creation" }], { session });
          const [statusActivity] = await LeadActivity.create([{ leadId: lead._id, assignmentWorkspace, performedBy: actorId, action: "LEAD_UPDATED", changes: [{ field: "leadStatus", oldValue: "New", newValue: "Assigned" }], description: "Lead status updated on assignment" }], { session });
          events.push({ eventKey: `lead-assignment:${assignmentActivity._id}`, title: "Lead Assigned", message: `Lead ${lead.customerName} assigned.`, recordType: "lead", recordId: lead._id, recordNumber: lead.leadNumber, assignmentWorkspace });
          events.push({ eventKey: `lead-status:${statusActivity._id}`, title: "Lead Status Changed", message: `Lead ${lead.customerName} status changed to Assigned.`, recordType: "lead", recordId: lead._id, recordNumber: lead.leadNumber });
        }
        await notificationEvents.notifyAdminsInTransaction(events, session);
        if (lead.assignedSalesPerson) await notificationEvents.notifySalesExecutiveInTransaction(events.filter((event) => event.title === "Lead Assigned"), lead.assignedSalesPerson, session);
        return lead;
      });
    } catch (error) {
      if (attempt >= 4 || error.code !== 11000 || !error.keyPattern?.leadNumber) {
        throw error;
      }
    }
  }
}

// Sales Executive and Team Leader can access only directly assigned leads
const getLeadAccessFilter = (req) => {
  if (
    req.user.role === "Sales Executive" ||
    req.user.role === "Team Leader"
  ) {
    return {
      assignedSalesPerson: req.user.id,
    };
  }

  return {};
};

// Get nested field value using dot notation
const getNestedValue = (object, path) => {
  return path.split(".").reduce((value, key) => {
    return value == null ? undefined : value[key];
  }, object);
};

// Convert values into a consistent format for activity comparison
const normalizeActivityValue = (value) => {
  if (value === undefined || value === null) return null;

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (value?._id) {
    return String(value._id);
  }

  if (value?._bsontype === "ObjectId") {
    return String(value);
  }

  if (typeof value === "object") {
    return JSON.parse(JSON.stringify(value));
  }

  return value;
};

const valuesAreDifferent = (oldValue, newValue) => {
  return (
    JSON.stringify(normalizeActivityValue(oldValue)) !==
    JSON.stringify(normalizeActivityValue(newValue))
  );
};

// Create Lead
const createLead = async (req, res) => {
  try {
    const role = req.user.role === "Admin" ? null : await Role.findOne({ name: req.user.role, isActive: true }).lean();
    if (req.user.role !== "Admin" && role?.permissions?.["leads:create"] !== true) {
      return res.status(403).json({ success: false, message: "Create leads permission required" });
    }
    if (req.body.assignedSalesPerson) {
      const access = await loadAssignmentAccess(req.user.id);
      if (!assignmentPermission(access, "leads:assign")) return res.status(403).json({ success: false, message: "Lead assignment permission required" });
    }

    const {
      customerName,
      mobileNumber,
      emailAddress,
      alternateContactNumber,
      city,
      propertyType,
      projectType,
      requirementDescription,
      requirementDescriptionI18n,
      requirements,
      estimatedProjectBudget,
      expectedStartDate,
      leadSource,
      leadPriority,
      assignedSalesPerson,
      remarks,
      enquiryDate,
    } = req.body;

    if (!customerName || !mobileNumber) {
      return res.status(400).json({
        success: false,
        message: "Customer name and mobile number are required",
      });
    }

    if (typeof mobileNumber !== "string" || !/^[0-9]{10}$/.test(mobileNumber)) {
      throw new LeadRequestError(400, "Mobile number must contain exactly 10 digits");
    }
    if (alternateContactNumber != null && alternateContactNumber !== "" && (typeof alternateContactNumber !== "string" || !/^[0-9]{10}$/.test(alternateContactNumber))) {
      throw new LeadRequestError(400, "Alternate mobile number must contain exactly 10 digits.");
    }
    if (emailAddress != null && typeof emailAddress !== "string") {
      throw new LeadRequestError(400, "Email address must be text");
    }

    const normalizedEmail = emailAddress?.trim().toLowerCase();
    if (normalizedEmail && (normalizedEmail.length > 254 || normalizedEmail.indexOf("@") > 64 || !/^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(normalizedEmail))) {
      throw new LeadRequestError(400, "Enter a valid email address.");
    }

    if (!validOptionalLeadDate(expectedStartDate)) throw new LeadRequestError(400, "Expected Start Date must be a valid calendar date.");
    if (!validOptionalLeadDate(enquiryDate)) throw new LeadRequestError(400, "Date of Enquiry must be a valid calendar date.");

    if (projectType !== undefined && !projectTypes.has(projectType)) {
      throw new LeadRequestError(400, "Invalid Project Type");
    }
    if (propertyType != null && propertyType !== "" && !propertyTypes.includes(propertyType)) {
      throw new LeadRequestError(400, "Invalid Property Type");
    }

    const requirementsError = validateRequirements(requirements);

    if (requirementDescriptionI18n !== undefined && !validDescriptionTranslations(requirementDescriptionI18n)) {
      throw new LeadRequestError(400, "Invalid requirement description translations");
    }

    if (requirementsError) {
      return res.status(400).json({
        success: false,
        message: requirementsError,
      });
    }

    const lead = await createLeadWithActivity({
      customerName: customerName.trim(),
      mobileNumber: mobileNumber.trim(),
      emailAddress: normalizedEmail || undefined,
      alternateContactNumber: alternateContactNumber || undefined,
      city: city || undefined,
      propertyType: propertyType || undefined,
      projectType: projectType || undefined,
      requirementDescription: requirementDescription || undefined,
      requirementDescriptionI18n: requirementDescriptionI18n && { ...requirementDescriptionI18n, ...(requirementDescriptionI18n.sourceLanguage === "" ? { sourceLanguage: undefined } : {}) },
      requirements: requirements || undefined,
      estimatedProjectBudget:
        estimatedProjectBudget !== "" && estimatedProjectBudget != null
          ? Number(estimatedProjectBudget)
          : undefined,
      expectedStartDate: expectedStartDate || undefined,
      leadSource: leadSource || undefined,
      leadPriority: leadPriority || undefined,
      assignedSalesPerson: assignedSalesPerson || undefined,
      remarks: remarks || undefined,
      enquiryDate: enquiryDate || undefined,
    }, req.user.id);

    return res.status(201).json({
      success: true,
      message: "Lead created successfully",
      data: presentLead(lead, req.headers?.["accept-language"]),
    });
  } catch (error) {
    return sendLeadError(res, error);
  }
};

// Get All Leads
const getAllLeads = async (req, res) => {
  try {
    const filter = leadVisibilityFilter(req.leadVisibility);

    const leads = await Lead.find(filter)
      .populate("assignedSalesPerson", "name email role")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      totalLeads: leads.length,
      data: leads.map((lead) => presentLead(lead, req.headers?.["accept-language"])),
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Team scope is derived only from the authenticated Team Leader.
const getTeamLeads = async (req, res) => {
  if (req.user?.role !== "Team Leader") return res.status(403).json({ success: false, message: "Team Leader access required" });
  try {
    const members = await require("../models/User").find({ role: "Sales Executive", teamLeader: req.user.id }).select("_id name").lean();
    const memberIds = members.map((member) => member._id);
    const leads = await Lead.find({ $expr: { $in: [{ $convert: { input: "$assignedSalesPerson", to: "objectId", onError: null, onNull: null } }, memberIds] } }).select("_id leadStatus assignedSalesPerson assignmentWorkspace").lean();
    const data = leads.map(({ assignmentWorkspace, ...lead }) => ({ ...lead, leadStatus: assignmentWorkspace ? lead.leadStatus : "Assigned" }));
    return res.status(200).json({ success: true, data, members });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to fetch team leads" });
  }
};

// A single snapshot ties team membership and lead ownership to the same read.
const getTeamMember = async (req, res) => {
  if (req.user?.role !== "Team Leader") return res.status(403).json({ success: false, message: "Team Leader access required" });
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(400).json({ success: false, message: "Invalid team member ID" });
  try {
    const [member] = await User.aggregate([
      { $match: { _id: new mongoose.Types.ObjectId(req.params.id), role: "Sales Executive", teamLeader: new mongoose.Types.ObjectId(req.user.id) } },
      { $lookup: { from: Lead.collection.name, let: { memberId: "$_id" }, pipeline: [
        { $match: { $expr: { $eq: [{ $convert: { input: "$assignedSalesPerson", to: "objectId", onError: null, onNull: null } }, "$$memberId"] } } },
        { $project: { leadNumber: 1, customerName: 1, mobileNumber: 1, emailAddress: 1, city: 1, propertyType: 1, leadSource: 1, enquiryDate: 1, createdAt: 1, leadStatus: { $cond: [{ $ifNull: ["$assignmentWorkspace", false] }, "$leadStatus", "Assigned"] }, projectType: { $cond: [{ $ifNull: ["$assignmentWorkspace", false] }, "$projectType", "$$REMOVE"] } } },
        { $sort: { createdAt: -1, _id: -1 } },
      ], as: "leads" } },
      { $project: { name: 1, email: 1, mobile: 1, department: 1, role: 1, isActive: 1, leads: 1 } },
    ]).readConcern("snapshot");
    if (!member) return res.status(404).json({ success: false, message: "Team member not found" });
    return res.status(200).json({ success: true, data: member });
  } catch {
    return res.status(500).json({ success: false, message: "Unable to fetch team member" });
  }
};

const getTeamMemberLead = async (req, res) => {
  if (req.user?.role !== "Team Leader") return res.status(403).json({ success: false, message: "Team Leader access required" });
  if (![req.params.id, req.params.leadId].every(mongoose.isObjectIdOrHexString)) return res.status(400).json({ success: false, message: "Invalid member or lead ID" });
  try {
    const memberId = new mongoose.Types.ObjectId(req.params.id);
    const leaderId = new mongoose.Types.ObjectId(req.user.id);
    const related = (collection, as, extra = []) => ({ $lookup: {
      from: collection, let: { leadId: "$_id", workspace: "$assignmentWorkspace" }, pipeline: [
        { $match: { $expr: { $and: [{ $eq: ["$leadId", "$$leadId"] }, { $ne: [{ $ifNull: ["$$workspace", null] }, null] }, { $eq: [{ $ifNull: ["$assignmentWorkspace", null] }, "$$workspace"] }] } } },
        ...extra,
      ], as,
    } });
    const actorLookup = [
      { $lookup: { from: User.collection.name, localField: "performedBy", foreignField: "_id", pipeline: [{ $project: { name: 1, email: 1, role: 1 } }], as: "actor" } },
      { $set: { performedBy: { $arrayElemAt: ["$actor", 0] } } },
      { $project: { actor: 0 } },
      { $sort: { createdAt: -1, _id: -1 } },
    ];
    const followUpLookup = [
      { $lookup: { from: User.collection.name, localField: "createdBy", foreignField: "_id", pipeline: [{ $project: { name: 1, email: 1, role: 1 } }], as: "creator" } },
      { $set: { createdBy: { $arrayElemAt: ["$creator", 0] } } },
      { $project: { creator: 0 } },
      { $sort: { followUpDate: 1, followUpTime: 1 } },
    ];
    const [result] = await Lead.aggregate([
      { $match: { _id: new mongoose.Types.ObjectId(req.params.leadId), $expr: { $eq: [{ $convert: { input: "$assignedSalesPerson", to: "objectId", onError: null, onNull: null } }, memberId] } } },
      { $lookup: { from: User.collection.name, pipeline: [{ $match: { _id: memberId, role: "Sales Executive", teamLeader: leaderId } }, { $project: { name: 1, email: 1, role: 1 } }], as: "member" } },
      { $match: { "member.0": { $exists: true } } },
      ...(req.managementAccess?.viewActivity ? [related(LeadActivity.collection.name, "activities", actorLookup)] : [{ $set: { activities: [] } }]),
      ...(req.followUpPermissions?.view ? [related("followups", "followUps", followUpLookup)] : [{ $set: { followUps: [] } }]),
      related("quotations", "quotations", [{ $match: { isDeleted: { $ne: true } } }, { $sort: { createdAt: -1, _id: -1 } }]),
      { $set: { assignedSalesPerson: { $arrayElemAt: ["$member", 0] } } },
      { $project: { member: 0 } },
    ]).readConcern("snapshot");
    if (!result) return res.status(404).json({ success: false, message: "Lead not found or access denied" });
    const { activities, followUps, quotations, ...lead } = result;
    if (!lead.assignmentWorkspace) {
      for (const field of ["remarks", "requirements", "requirementDescription", "requirementDescriptionI18n", "expectedStartDate", "projectType"]) delete lead[field];
      lead.leadStatus = "Assigned";
    }
    return res.status(200).json({ success: true, data: { lead: presentLead(lead, req.headers?.["accept-language"]), activities, followUps, quotations } });
  } catch {
    return res.status(500).json({ success: false, message: "Unable to fetch team lead details" });
  }
};

// Get Single Lead
const getSingleLead = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Lead ID",
      });
    }

    const filter = {
      _id: id,
      ...leadVisibilityFilter(req.leadVisibility),
    };

    const lead = await Lead.findOne(filter).populate(
      "assignedSalesPerson",
      "name email role"
    );

    if (!lead) {
      return res.status(404).json({
        success: false,
        message: "Lead not found or access denied",
      });
    }

    return res.status(200).json({
      success: true,
      data: presentLead(lead, req.headers?.["accept-language"]),
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

function prepareUpdate(body, existingLead, allowedFields) {
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      Object.keys(body).some(field => field.startsWith("$") || field.includes("."))) {
    throw new LeadRequestError(400, "Use plain lead fields for updates");
  }
  const data = { ...body };
  if (Object.hasOwn(data, "assignmentWorkspace")) throw new LeadRequestError(403, "Assignment workspace cannot be changed directly");
  delete data.requirementDescriptionDisplay;

  if (Object.hasOwn(data, "estimatedProjectBudget")) {
    const value = data.estimatedProjectBudget;
    const budget = value === "" || value == null ? null : Number(value);
    if (budget !== null && !Number.isFinite(budget)) {
      throw new LeadRequestError(400, "Invalid estimated project budget");
    }
    if (budget !== (existingLead.estimatedProjectBudget ?? null)) {
      throw new LeadRequestError(403, "Estimated Project Budget cannot be changed after lead creation");
    }
    delete data.estimatedProjectBudget;
  }

  if (allowedFields) {
    const invalid = Object.keys(data).filter(field => !allowedFields.includes(field));
    if (invalid.length) {
      throw new LeadRequestError(403, `You are not allowed to update: ${invalid.join(", ")}`);
    }
  }

  if (Object.hasOwn(data, "requirementDescriptionI18n")) {
    const translations = data.requirementDescriptionI18n;
    if (!validDescriptionTranslations(translations)) {
      throw new LeadRequestError(400, "Invalid requirement description translations");
    }
    const previous = existingLead.requirementDescriptionI18n?.toObject?.() || existingLead.requirementDescriptionI18n || {};
    data.requirementDescriptionI18n = { ...previous, ...translations };
    if (!data.requirementDescriptionI18n.sourceLanguage) delete data.requirementDescriptionI18n.sourceLanguage;
  }

  if (Object.hasOwn(data, "mobileNumber") && (typeof data.mobileNumber !== "string" || !/^[0-9]{10}$/.test(data.mobileNumber))) {
    throw new LeadRequestError(400, "Mobile number must contain exactly 10 digits");
  }

  if (Object.hasOwn(data, "remarks")) {
    if (data.remarks == null || (typeof data.remarks === "string" && !data.remarks.trim())) delete data.remarks;
    else if (typeof data.remarks !== "string") throw new LeadRequestError(400, "Remarks must be text");
    else data.remarks = [existingLead.remarks, data.remarks.trim()].filter(Boolean).join("\n");
  }

  if (data.assignedSalesPerson === "") delete data.assignedSalesPerson;
  if (data.propertyType === "" || data.propertyType === existingLead.propertyType) delete data.propertyType;
  if (Object.hasOwn(data, "propertyType") && !propertyTypes.includes(data.propertyType)) {
    throw new LeadRequestError(400, "Invalid Property Type");
  }
  if (Object.hasOwn(data, "projectType") && data.projectType !== existingLead.projectType &&
      !projectTypes.has(data.projectType)) {
    throw new LeadRequestError(400, "Invalid Project Type");
  }

  if (data.requirements !== undefined) {
    const requirementsError = validateRequirements(data.requirements);
    if (requirementsError) throw new LeadRequestError(400, requirementsError);

    for (const [key, value] of Object.entries(data.requirements)) {
      if (key === "workSelections") {
        for (const [name, selected] of Object.entries(value)) {
          data[`requirements.workSelections.${name}`] = selected;
        }
      } else {
        data[`requirements.${key}`] = value;
      }
    }
    delete data.requirements;
  }

  return data;
}

async function startNewWorkspace(previous, session) {
  await LeadWorkspaceArchive.create([{
    leadId: previous._id,
    assignmentWorkspace: previous.assignmentWorkspace || null,
    assignedSalesPerson: previous.assignedSalesPerson || null,
    snapshot: previous.toObject ? previous.toObject() : previous,
  }], { session });
  return new mongoose.Types.ObjectId();
}

const workspaceUnset = { remarks: 1, requirements: 1, requirementDescription: 1, requirementDescriptionI18n: 1, expectedStartDate: 1, projectType: 1 };

function assignmentChange(previous, next) {
  return {
    field: "assignedSalesPerson",
    oldValue: previous == null ? null : String(previous),
    newValue: next == null ? null : String(next),
  };
}

async function saveLeadUpdate(req, res, drawer = false) {
  const { id } = req.params;
  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(400).json({ success: false, message: "Invalid Lead ID" });
  }

  const role = req.user.role;
  if (drawer && !["Admin", "Team Leader", "Sales Executive"].includes(role)) {
    return res.status(403).json({ success: false, message: "This lead drawer is read-only" });
  }

  try {
    const changesAssignment = Object.hasOwn(req.body ?? {}, "assignedSalesPerson");
    const access = changesAssignment ? await loadAssignmentAccess(req.user.id) : null;
    if (changesAssignment && !access) throw new LeadRequestError(403, "Lead assignment permission required");
    const onlyAssignment = changesAssignment && Object.keys(req.body).every((key) => key === "assignedSalesPerson");
    const scope = changesAssignment && onlyAssignment ? await assignmentScope(access) : getLeadAccessFilter(req);
    const filter = { _id: id, ...scope };
    await notificationEvents.ensureNotificationIndexes();
    const lead = await Lead.db.transaction(async (session) => {
      const previous = await Lead.findOne(filter).session(session);
      if (!previous) {
        throw new LeadRequestError(404, "Lead not found or access denied");
      }
      const editableFields = ["customerName", "mobileNumber", "emailAddress", "alternateContactNumber", "city", "propertyType", "projectType", "requirementDescription", "requirementDescriptionI18n", "requirements", "expectedStartDate", "leadSource", "leadPriority", "leadStatus", "remarks", "enquiryDate", "assignedSalesPerson"];
      const allowedFields = role === "Admin" ? (drawer ? [...DRAWER_UPDATE_FIELDS, "assignedSalesPerson"] : null) : (drawer ? [...DRAWER_UPDATE_FIELDS, "assignedSalesPerson"] : editableFields);
      if (drawer && Object.hasOwn(req.body ?? {}, "estimatedProjectBudget")) {
        throw new LeadRequestError(403, "You are not allowed to update: estimatedProjectBudget");
      }
      if (drawer && Object.hasOwn(req.body ?? {}, "assignedSalesPerson") &&
          !mongoose.isObjectIdOrHexString(req.body.assignedSalesPerson)) {
        throw new LeadRequestError(400, "Select an active Team Leader or Sales Executive");
      }
      const data = prepareUpdate(req.body, previous, allowedFields);
      const permissionForField = (field) => {
        if (field === "assignedSalesPerson" || field === "requirementDescriptionDisplay") return null;
        if (field === "leadStatus") return "updateStatus";
        if (field === "remarks") return "addNotes";
        if (field.startsWith("requirements.") || ["propertyType", "projectType", "requirementDescription", "requirementDescriptionI18n"].includes(field)) return "updateRequirements";
        return "update";
      };
      for (const [field, value] of Object.entries(data)) {
        const permission = permissionForField(field);
        if (permission && valuesAreDifferent(getNestedValue(previous, field), value) && !req.managementAccess?.[permission]) {
          throw new LeadRequestError(403, `Lead ${permission} permission required`);
        }
      }
      if (role === "Sales Executive" && Object.hasOwn(data, "leadStatus") && data.leadStatus !== previous.leadStatus) {
        if (terminalLeadStatuses.has(previous.leadStatus)) throw new LeadRequestError(403, "A final lead status cannot be changed by a Sales Executive");
        if (!salesEditableLeadStatuses.has(data.leadStatus)) throw new LeadRequestError(400, "Select Pending, Follow-up, Won, Lost or Closed");
        if (previous.leadStatus !== "Pending" && !legacyWorkingStatuses.has(previous.leadStatus)) throw new LeadRequestError(403, "Ask an Admin or Team Leader to correct the existing lead status");
      }
      if (role === "Team Leader" && Object.hasOwn(data, "leadStatus") && data.leadStatus !== previous.leadStatus && !editableLeadStatuses.has(data.leadStatus)) throw new LeadRequestError(400, "Select Pending, Won, Lost or Closed");
      if (!["Admin", "Team Leader", "Sales Executive"].includes(role)) {
        throw new LeadRequestError(403, "This role has read-only lead access");
      }
      if (Object.hasOwn(data, "assignedSalesPerson")) {
        const required = assignmentChangePermission(previous.assignedSalesPerson, data.assignedSalesPerson);
        if (required && !assignmentPermission(access, required)) throw new LeadRequestError(403, `${required} permission required`);
      }
      await validateAssignee(data.assignedSalesPerson, session);
      const assignmentRequested = Object.hasOwn(data, "assignedSalesPerson") && data.assignedSalesPerson != null && String(data.assignedSalesPerson) !== String(previous.assignedSalesPerson ?? "");
      const assignmentChanged = Object.hasOwn(data, "assignedSalesPerson") && String(data.assignedSalesPerson ?? "") !== String(previous.assignedSalesPerson ?? "");
      if (assignmentRequested) data.leadStatus = "Assigned";
      if (assignmentChanged) {
        data.assignmentWorkspace = await startNewWorkspace(previous, session);
        if (Object.hasOwn(data, "requirementDescriptionI18n")) {
          const submitted = req.body.requirementDescriptionI18n;
          const old = previous.requirementDescriptionI18n?.toObject?.() || previous.requirementDescriptionI18n || {};
          const fresh = Object.fromEntries(Object.entries(submitted).filter(([key, value]) => value && value !== old[key]));
          if (Object.keys(fresh).length) data.requirementDescriptionI18n = fresh;
          else delete data.requirementDescriptionI18n;
        }
        if (Object.hasOwn(data, "remarks")) {
          const submitted = req.body.remarks.trim();
          if (submitted === String(previous.remarks || "").trim()) delete data.remarks;
          else data.remarks = submitted;
        }
        for (const field of ["requirementDescription", "expectedStartDate", "projectType"]) {
          if (Object.hasOwn(data, field) && !valuesAreDifferent(getNestedValue(previous, field), field === "expectedStartDate" && data[field] ? new Date(data[field]) : data[field])) delete data[field];
        }
        const newRequirements = {};
        for (const field of Object.keys(data).filter((key) => key.startsWith("requirements."))) {
          const value = data[field];
          if (valuesAreDifferent(getNestedValue(previous, field), value)) {
            const parts = field.split(".").slice(1);
            let target = newRequirements;
            for (const part of parts.slice(0, -1)) target = target[part] ||= {};
            target[parts.at(-1)] = value;
          }
          delete data[field];
        }
        if (Object.keys(newRequirements).length) data.requirements = newRequirements;
      }

      const unset = { ...workspaceUnset };
      for (const field of Object.keys(unset)) if (Object.hasOwn(data, field)) delete unset[field];

      const updated = Object.keys(data).length ? await Lead.findOneAndUpdate(
        filter,
        { $set: data, ...(assignmentChanged ? { $unset: unset } : {}) },
        { returnDocument: "after", runValidators: true, session }
      ) : previous;

      if (!updated) {
        throw new LeadRequestError(404, "Lead not found or access denied");
      }

      const changes = Object.keys(data)
        .filter(field => field !== "assignedSalesPerson" && field !== "assignmentWorkspace" && field !== "requirementDescriptionI18n")
        .flatMap(field => {
          const selection = field.startsWith("requirements.workSelections.");
          const name = field.split(".").at(-1);
          const oldValue = getNestedValue(previous, field) ?? (selection ? previous.requirements[name] > 0 : null);
          const newValue = getNestedValue(updated, field) ?? (selection ? updated.requirements[name] > 0 : null);
          return valuesAreDifferent(oldValue, newValue)
            ? [{ field, oldValue: normalizeActivityValue(oldValue), newValue: normalizeActivityValue(newValue) }]
            : [];
        });

      const assignment = assignmentChange(previous.assignedSalesPerson, updated.assignedSalesPerson);
      if (assignment.oldValue !== assignment.newValue) {
        const [activity] = await LeadActivity.create([{
          leadId: updated._id,
          assignmentWorkspace: assignmentChanged ? previous.assignmentWorkspace || null : updated.assignmentWorkspace || null,
          performedBy: req.user.id,
          action: "LEAD_ASSIGNED",
          changes: [assignment],
          description: "Lead assigned to a different team member",
        }], { session });
        if (assignment.newValue) {
          const event = { eventKey: `lead-assignment:${activity._id}`, title: assignment.oldValue ? "Lead Reassigned" : "Lead Assigned", message: `Lead ${updated.customerName} ${assignment.oldValue ? "reassigned" : "assigned"}.`, recordType: "lead", recordId: updated._id, recordNumber: updated.leadNumber || "", assignmentWorkspace: updated.assignmentWorkspace || null };
          await notificationEvents.notifyAdminsInTransaction([event], session);
          await notificationEvents.notifySalesExecutiveInTransaction([event], assignment.newValue, session);
        }
      }

      if (changes.length) {
        const [activity] = await LeadActivity.create([{
          leadId: updated._id,
          assignmentWorkspace: assignmentChanged ? previous.assignmentWorkspace || null : updated.assignmentWorkspace || null,
          performedBy: req.user.id,
          action: "LEAD_UPDATED",
          changes,
          description: "Lead information updated",
        }], { session });
        const statusChange = changes.find((change) => change.field === "leadStatus");
        if (statusChange) await notificationEvents.notifyAdminsInTransaction([{ eventKey: `lead-status:${activity._id}`, title: "Lead Status Changed", message: `Lead ${updated.customerName} status changed to ${statusChange.newValue}.`, recordType: "lead", recordId: updated._id, recordNumber: updated.leadNumber || "" }], session);
      }

      return updated.populate("assignedSalesPerson", "name email role");
    });

    return res.status(200).json({
      success: true,
      message: "Lead updated successfully",
      data: presentLead(lead, req.headers?.["accept-language"]),
    });
  } catch (error) {
    return sendLeadError(res, error);
  }
}

const updateLead = (req, res) => saveLeadUpdate(req, res);
const updateLeadFromDrawer = (req, res) => saveLeadUpdate(req, res, true);

const getDrawerAssignees = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(400).json({ success: false, message: "Invalid Lead ID" });
  }
  try {
    const access = await loadAssignmentAccess(req.user.id);
    if (!assignmentPermission(access, "leads:assign") && !assignmentPermission(access, "leads:reassign")) return res.status(403).json({ success: false, message: "Lead assignment permission required" });
    if (!await Lead.exists({ _id: id, ...await assignmentScope(access) })) {
      throw new LeadRequestError(404, "Lead not found or access denied");
    }
    const data = await User.find(eligibleAssigneeFilter).select("name role").sort({ name: 1 }).lean();
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return sendLeadError(res, error, "Unable to load eligible assignees.");
  }
};

const getAssignmentPermissions = async (req, res) => {
  try {
    const access = await loadAssignmentAccess(req.user.id);
    if (!access) return res.status(403).json({ success: false, message: "Account is inactive or unavailable" });
    return res.status(200).json({ success: true, data: {
      assign: assignmentPermission(access, "leads:assign"),
      reassign: assignmentPermission(access, "leads:reassign"),
      bulkAssign: assignmentPermission(access, "leads:bulkAssign"),
    } });
  } catch { return res.status(500).json({ success: false, message: "Unable to load assignment permissions" }); }
};

// Bulk Assign Leads - Admin Only
const bulkAssignLeads = async (req, res) => {
  const { leadIds, assigneeId } = req.body ?? {};

  const isId = (id) =>
    typeof id === "string" && mongoose.isObjectIdOrHexString(id);

  if (
    !Array.isArray(leadIds) ||
    !leadIds.length ||
    !leadIds.every(isId) ||
    !isId(assigneeId)
  ) {
    return res.status(400).json({
      success: false,
      message: "Provide valid lead IDs and an assignee ID",
    });
  }

  const ids = [...new Set(leadIds.map((id) => id.toLowerCase()))];

  try {
    const access = await loadAssignmentAccess(req.user.id);
    if (!assignmentPermission(access, "leads:bulkAssign")) throw new LeadRequestError(403, "leads:bulkAssign permission required");
    const filter = { _id: { $in: ids }, $and: [await assignmentScope(access), leadVisibilityFilter(req.leadVisibility)] };
    await notificationEvents.ensureNotificationIndexes();
    const data = await Lead.db.transaction(async (session) => {
      const assignee = await activeAssignee(assigneeId, session);
      if (!assignee) {
        throw new LeadRequestError(400, "Select an active Team Leader or Sales Executive");
      }

      const previousLeads = await Lead.find(filter)
        .session(session)
        .lean();

      if (previousLeads.length !== ids.length) {
        throw new LeadRequestError(404,
          "Some selected leads no longer exist. Refresh the leads and try again.");
      }

      for (const previous of previousLeads) {
        const required = assignmentChangePermission(previous.assignedSalesPerson, assignee._id);
        if (required && !assignmentPermission(access, required)) throw new LeadRequestError(403, `${required} permission required`);
      }

      const { matchedCount } = await Lead.updateMany(
        filter,
        { $set: { assignedSalesPerson: assignee._id } },
        { runValidators: true, session }
      );

      if (matchedCount !== ids.length) {
        throw new LeadRequestError(409, "Selected leads changed. Refresh the leads before trying again.");
      }

      const reassignedLeads = previousLeads.filter((lead) => String(lead.assignedSalesPerson ?? "") !== String(assignee._id));
      for (const previous of reassignedLeads) {
        const assignmentWorkspace = await startNewWorkspace(previous, session);
        previous.nextAssignmentWorkspace = assignmentWorkspace;
        await Lead.updateOne({ _id: previous._id }, { $set: { assignmentWorkspace }, $unset: workspaceUnset }, { session });
      }
      const statusChanges = reassignedLeads.filter((lead) => lead.leadStatus !== "Assigned");
      if (statusChanges.length) {
        const result = await Lead.updateMany({ _id: { $in: statusChanges.map((lead) => lead._id) } }, { $set: { leadStatus: "Assigned" } }, { runValidators: true, session });
        if (result.matchedCount !== statusChanges.length) throw new LeadRequestError(409, "Selected leads changed. Refresh the leads before trying again.");
        const statusActivities = await LeadActivity.insertMany(statusChanges.map((lead) => ({ leadId: lead._id, assignmentWorkspace: lead.assignmentWorkspace || null, performedBy: req.user.id, action: "LEAD_UPDATED", changes: [{ field: "leadStatus", oldValue: lead.leadStatus ?? null, newValue: "Assigned" }], description: "Lead status updated on assignment" })), { session });
        const byId = new Map(statusChanges.map((lead) => [String(lead._id), lead]));
        await notificationEvents.notifyAdminsInTransaction(statusActivities.map((activity) => {
          const lead = byId.get(String(activity.leadId));
          return { eventKey: `lead-status:${activity._id}`, title: "Lead Status Changed", message: `Lead ${lead.customerName} status changed to Assigned.`, recordType: "lead", recordId: lead._id, recordNumber: lead.leadNumber || "" };
        }), session);
      }

      const activityRecords = previousLeads.flatMap((lead) => {
        const change = assignmentChange(lead.assignedSalesPerson, assignee._id);
        return change.oldValue === change.newValue ? [] : [{
          leadId: lead._id,
          assignmentWorkspace: lead.assignmentWorkspace || null,
          performedBy: req.user.id,
          action: "LEAD_ASSIGNED",
          changes: [change],
          description: "Lead assigned through bulk assignment",
        }];
      });

      if (activityRecords.length) {
        const savedActivities = await LeadActivity.insertMany(activityRecords, { session });
        const leadById = new Map(previousLeads.map((lead) => [String(lead._id), lead]));
        const assignmentEvents = savedActivities.map((activity) => {
          const lead = leadById.get(String(activity.leadId));
          const oldValue = activity.changes[0].oldValue;
          return { eventKey: `lead-assignment:${activity._id}`, title: oldValue ? "Lead Reassigned" : "Lead Assigned", message: `Lead ${lead.customerName} ${oldValue ? "reassigned" : "assigned"}.`, recordType: "lead", recordId: lead._id, recordNumber: lead.leadNumber || "", assignmentWorkspace: lead.nextAssignmentWorkspace || null };
        });
        await notificationEvents.notifyAdminsInTransaction(assignmentEvents, session);
        await notificationEvents.notifySalesExecutiveInTransaction(assignmentEvents, assignee._id, session);
      }
      return { assignedCount: matchedCount, assignedSalesPerson: assignee };
    });

    return res.status(200).json({ success: true, data });
  } catch (error) {
    return sendLeadError(res, error, "Unable to assign the selected leads");
  }
};

// Get Lead Activities

const getLeadActivities = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Lead ID",
      });
    }

    // Check lead access
    const filter = {
      _id: id,
      ...leadVisibilityFilter(req.leadVisibility),
    };

    const lead = await Lead.findOne(filter).select("_id assignmentWorkspace");

    if (!lead) {
      return res.status(404).json({
        success: false,
        message: "Lead not found or access denied",
      });
    }

    const activities = await LeadActivity.find({
      leadId: id,
      ...(req.user.role === "Admin" ? {} : { assignmentWorkspace: lead.assignmentWorkspace || null }),
    })
      .populate("performedBy", "name email role")
      .sort({ createdAt: -1, _id: -1 });

    // Collect assigned user IDs from activity changes.
    const assignedUserIds = [
      ...new Set(
        activities.flatMap((activity) =>
          (activity.changes || [])
            .filter((change) => change.field === "assignedSalesPerson")
            .flatMap((change) => [change.oldValue, change.newValue])
            .filter(Boolean)
            .map((value) => {
              const userId =
                typeof value === "object" && value._id
                  ? value._id
                  : value;

              return String(userId);
            })
            .filter((userId) =>
              mongoose.Types.ObjectId.isValid(userId)
            )
        )
      ),
    ];

    // Fetch user names.
    const assignedUsers = assignedUserIds.length
      ? await User.find({
          _id: { $in: assignedUserIds },
        })
          .select("_id name")
          .lean()
      : [];

    const assignedUserMap = new Map(
      assignedUsers.map((user) => [
        String(user._id),
        user.name,
      ])
    );

    // Replace assignedSalesPerson IDs with names in API response.
    const formattedActivities = activities.map((activity) => {
      const formattedActivity = activity.toObject();

      formattedActivity.changes = (
        formattedActivity.changes || []
      ).map((change) => {
        if (change.field !== "assignedSalesPerson") {
          return change;
        }

        const resolveUserName = (value) => {
          if (!value) return "Unassigned";

          const userId =
            typeof value === "object" && value._id
              ? String(value._id)
              : String(value);

          if (!mongoose.Types.ObjectId.isValid(userId)) {
            return userId;
          }

          return assignedUserMap.get(userId) || "Unknown User";
        };

        return {
          ...change,
          oldValue: resolveUserName(change.oldValue),
          newValue: resolveUserName(change.newValue),
        };
      });

      return formattedActivity;
    });

    return res.status(200).json({
      success: true,
      totalActivities: formattedActivities.length,
      data: formattedActivities,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

const getLeadWorkspaceHistory = async (req, res) => {
  if (req.user.role !== "Admin") return res.status(403).json({ success: false, message: "Admin access required" });
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(400).json({ success: false, message: "Invalid Lead ID" });
  try {
    const data = await LeadWorkspaceArchive.find({ leadId: req.params.id }).sort({ createdAt: -1 }).lean();
    return res.status(200).json({ success: true, data });
  } catch {
    return res.status(500).json({ success: false, message: "Unable to fetch lead history" });
  }
};


// Delete Lead - Admin Only
const deleteLead = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Lead ID",
      });
    }

    const lead = await Lead.db.transaction(async (session) => {
      const filter = { _id: id, ...getLeadAccessFilter(req) };
      // Quotation creation writes the same lead in its transaction, preventing a race.
      const existing = await Lead.findOneAndUpdate(filter, { $inc: { __v: 1 } }, { session, timestamps: false, returnDocument: "after" });
      if (!existing) return null;
      if (await Quotation.exists({ leadId: existing._id, isDeleted: { $ne: true } }).session(session)) {
        const error = new Error("Cannot delete a lead with an active quotation.");
        error.status = 409;
        throw error;
      }
      await Lead.deleteOne(filter, { session });
      return existing;
    });

    if (!lead) {
      return res.status(404).json({
        success: false,
        message: "Lead not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Lead deleted successfully",
    });
  } catch (error) {
    return res.status(error.status === 409 ? 409 : 500).json({
      success: false,
      message: error.message,
    });
  }
};

module.exports = {
  createLead,
  getAllLeads,
  getTeamLeads,
  getTeamMember,
  getTeamMemberLead,
  getSingleLead,
  updateLead,
  updateLeadFromDrawer,
  getDrawerAssignees,
  getAssignmentPermissions,
  bulkAssignLeads,
  deleteLead,
  getLeadActivities,
  getLeadWorkspaceHistory,
};
