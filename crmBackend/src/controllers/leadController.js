
const mongoose = require("mongoose");
const Lead = require("../models/Lead");
const User = require("../models/User");
const LeadActivity = require("../models/LeadActivity");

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

// Sales Executive allowed update fields
const DRAWER_UPDATE_FIELDS = ["expectedStartDate", "leadStatus", "remarks"];
const SALES_EXECUTIVE_FIELDS = ["requirements", "propertyType", "projectType", ...DRAWER_UPDATE_FIELDS];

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
  for (let attempt = 0; ; attempt++) {
    try {
      return await Lead.db.transaction(async (session) => {
        await validateAssignee(data.assignedSalesPerson, session);
        const latest = await Lead.findOne({ leadNumber: /^LD-[0-9]+$/ })
          .select("leadNumber")
          .sort({ leadNumber: -1 })
          .collation({ locale: "en", numericOrdering: true })
          .session(session)
          .lean();
        const nextNumber = latest ? Number(latest.leadNumber.slice(3)) + 1 : 1;
        const leadNumber = `LD-${String(nextNumber).padStart(5, "0")}`;
        const [lead] = await Lead.create([{ ...data, leadNumber }], { session });
        await LeadActivity.create([{
          leadId: lead._id,
          performedBy: actorId,
          action: "LEAD_CREATED",
          description: "Lead created successfully",
        }], { session });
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
    if (req.user.role !== "Admin") {
      return res.status(403).json({
        success: false,
        message: "Only Admin can create leads",
      });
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
      requirements,
      estimatedProjectBudget,
      expectedStartDate,
      leadSource,
      leadPriority,
      assignedSalesPerson,
      leadStatus,
      remarks,
      enquiryDate,
    } = req.body;

    if (!customerName || !mobileNumber) {
      return res.status(400).json({
        success: false,
        message: "Customer name and mobile number are required",
      });
    }

    if (projectType !== undefined && !projectTypes.has(projectType)) {
      throw new LeadRequestError(400, "Invalid Project Type");
    }
    if (propertyType != null && propertyType !== "" && !propertyTypes.includes(propertyType)) {
      throw new LeadRequestError(400, "Invalid Property Type");
    }

    const requirementsError = validateRequirements(requirements);

    if (requirementsError) {
      return res.status(400).json({
        success: false,
        message: requirementsError,
      });
    }

    const lead = await createLeadWithActivity({
      customerName: customerName.trim(),
      mobileNumber: mobileNumber.trim(),
      emailAddress: emailAddress || undefined,
      alternateContactNumber: alternateContactNumber || undefined,
      city: city || undefined,
      propertyType: propertyType || undefined,
      projectType: projectType || undefined,
      requirementDescription: requirementDescription || undefined,
      requirements: requirements || undefined,
      estimatedProjectBudget:
        estimatedProjectBudget !== "" && estimatedProjectBudget != null
          ? Number(estimatedProjectBudget)
          : undefined,
      expectedStartDate: expectedStartDate || undefined,
      leadSource: leadSource || undefined,
      leadPriority: leadPriority || undefined,
      assignedSalesPerson: assignedSalesPerson || undefined,
      leadStatus: leadStatus || undefined,
      remarks: remarks || undefined,
      enquiryDate: enquiryDate || undefined,
    }, req.user.id);

    return res.status(201).json({
      success: true,
      message: "Lead created successfully",
      data: lead,
    });
  } catch (error) {
    return sendLeadError(res, error);
  }
};

// Get All Leads
const getAllLeads = async (req, res) => {
  try {
    const filter = getLeadAccessFilter(req);

    const leads = await Lead.find(filter)
      .populate("assignedSalesPerson", "name email role")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      totalLeads: leads.length,
      data: leads,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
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
      ...getLeadAccessFilter(req),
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
      data: lead,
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
  if (drawer && role !== "Admin" && role !== "Sales Executive") {
    return res.status(403).json({ success: false, message: "This lead drawer is read-only" });
  }

  const filter = { _id: id, ...getLeadAccessFilter(req) };

  try {
    const lead = await Lead.db.transaction(async (session) => {
      const previous = await Lead.findOne(filter).session(session);
      if (!previous) {
        throw new LeadRequestError(404, "Lead not found or access denied");
      }
      const allowedFields = drawer ? [...DRAWER_UPDATE_FIELDS, "assignedSalesPerson"]
        : role === "Sales Executive" ? SALES_EXECUTIVE_FIELDS : null;
      if (drawer && Object.hasOwn(req.body ?? {}, "estimatedProjectBudget")) {
        throw new LeadRequestError(403, "You are not allowed to update: estimatedProjectBudget");
      }
      if (drawer && Object.hasOwn(req.body ?? {}, "assignedSalesPerson") &&
          !mongoose.isObjectIdOrHexString(req.body.assignedSalesPerson)) {
        throw new LeadRequestError(400, "Select an active Team Leader or Sales Executive");
      }
      const data = prepareUpdate(req.body, previous, allowedFields);
      if (role !== "Admin" && role !== "Sales Executive") {
        throw new LeadRequestError(403, "This role has read-only lead access");
      }
      await validateAssignee(data.assignedSalesPerson, session);

      const updated = Object.keys(data).length ? await Lead.findOneAndUpdate(
        filter,
        { $set: data },
        { returnDocument: "after", runValidators: true, session }
      ) : previous;

      if (!updated) {
        throw new LeadRequestError(404, "Lead not found or access denied");
      }

      const changes = Object.keys(data)
        .filter(field => field !== "assignedSalesPerson")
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
        await LeadActivity.create([{
          leadId: updated._id,
          performedBy: req.user.id,
          action: "LEAD_ASSIGNED",
          changes: [assignment],
          description: "Lead assigned to a different team member",
        }], { session });
      }

      if (changes.length) {
        await LeadActivity.create([{
          leadId: updated._id,
          performedBy: req.user.id,
          action: "LEAD_UPDATED",
          changes,
          description: "Lead information updated",
        }], { session });
      }

      return updated.populate("assignedSalesPerson", "name email role");
    });

    return res.status(200).json({
      success: true,
      message: "Lead updated successfully",
      data: lead,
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
  if (req.user.role !== "Admin" && req.user.role !== "Sales Executive") {
    return res.status(403).json({ success: false, message: "This lead drawer is read-only" });
  }

  try {
    if (!await Lead.exists({ _id: id, ...getLeadAccessFilter(req) })) {
      throw new LeadRequestError(404, "Lead not found or access denied");
    }
    const data = await User.find(eligibleAssigneeFilter).select("name role").sort({ name: 1 }).lean();
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return sendLeadError(res, error, "Unable to load eligible assignees.");
  }
};

// Bulk Assign Leads - Admin Only
const bulkAssignLeads = async (req, res) => {
  if (req.user.role !== "Admin") {
    return res.status(403).json({
      success: false,
      message: "Admin access required",
    });
  }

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
  const filter = { _id: { $in: ids } };

  try {
    const data = await Lead.db.transaction(async (session) => {
      const assignee = await activeAssignee(assigneeId, session);
      if (!assignee) {
        throw new LeadRequestError(400, "Select an active Team Leader or Sales Executive");
      }

      const previousLeads = await Lead.find(filter)
        .select("_id assignedSalesPerson")
        .session(session)
        .lean();

      if (previousLeads.length !== ids.length) {
        throw new LeadRequestError(404,
          "Some selected leads no longer exist. Refresh the leads and try again.");
      }

      const { matchedCount } = await Lead.updateMany(
        filter,
        { $set: { assignedSalesPerson: assignee._id } },
        { runValidators: true, session }
      );

      if (matchedCount !== ids.length) {
        throw new LeadRequestError(409, "Selected leads changed. Refresh the leads before trying again.");
      }

      const activityRecords = previousLeads.flatMap((lead) => {
        const change = assignmentChange(lead.assignedSalesPerson, assignee._id);
        return change.oldValue === change.newValue ? [] : [{
          leadId: lead._id,
          performedBy: req.user.id,
          action: "LEAD_ASSIGNED",
          changes: [change],
          description: "Lead assigned through bulk assignment",
        }];
      });

      if (activityRecords.length) {
        await LeadActivity.insertMany(activityRecords, { session });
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
      ...getLeadAccessFilter(req),
    };

    const lead = await Lead.findOne(filter).select("_id");

    if (!lead) {
      return res.status(404).json({
        success: false,
        message: "Lead not found or access denied",
      });
    }

    const activities = await LeadActivity.find({
      leadId: id,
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


// Delete Lead - Admin Only
const deleteLead = async (req, res) => {
  try {
    if (req.user.role !== "Admin") {
      return res.status(403).json({
        success: false,
        message: "Only Admin can delete leads",
      });
    }

    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Lead ID",
      });
    }

    const lead = await Lead.findByIdAndDelete(id);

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
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

module.exports = {
  createLead,
  getAllLeads,
  getSingleLead,
  updateLead,
  updateLeadFromDrawer,
  getDrawerAssignees,
  bulkAssignLeads,
  deleteLead,
  getLeadActivities,
};
