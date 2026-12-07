
const mongoose = require("mongoose");
const Lead = require("../models/Lead");
const User = require("../models/User");

function validateRequirements(requirements) {
  if (requirements === undefined) return;

  if (
    requirements === null ||
    typeof requirements !== "object" ||
    Array.isArray(requirements)
  ) {
    return "Invalid lead requirements";
  }

  const {
    customerRequirements,
    interiorWorkRequirements,
    siteVisitRequired,
    expectedCompletionDate,
  } = requirements;

  if (
    [customerRequirements, interiorWorkRequirements].some(
      (value) => value !== undefined && typeof value !== "string"
    )
  ) {
    return "Customer Requirements and Interior Work Requirements must be text";
  }

  if (
    siteVisitRequired !== undefined &&
    typeof siteVisitRequired !== "boolean"
  ) {
    return "Site Visit Requirement must be Yes or No";
  }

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
const SALES_EXECUTIVE_FIELDS = [
  "requirements",
  "estimatedProjectBudget",
  "expectedStartDate",
  "leadStatus",
  "remarks",
];

const getLeadAccessFilter = (req) => {
  if (req.user.role === "Sales Executive") {
    return {
      assignedSalesPerson: req.user.id,
    };
  }

  return {};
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

    const requirementsError = validateRequirements(requirements);

    if (requirementsError) {
      return res.status(400).json({
        success: false,
        message: requirementsError,
      });
    }

    if (
      assignedSalesPerson &&
      !mongoose.Types.ObjectId.isValid(assignedSalesPerson)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid Assigned Sales Person ID",
      });
    }

    const leadCount = await Lead.countDocuments();
    const leadNumber = `LD-${String(leadCount + 1).padStart(5, "0")}`;

    const lead = await Lead.create({
      leadNumber,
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
    });

    return res.status(201).json({
      success: true,
      message: "Lead created successfully",
      data: lead,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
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

    const lead = await Lead.findOne(filter)
      .populate("assignedSalesPerson", "name email role");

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

// Update Lead
const updateLead = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Lead ID",
      });
    }

    const isSalesExecutive = req.user.role === "Sales Executive";

    const updateData = { ...req.body };

    // Sales Executive field-level permissions
    if (isSalesExecutive) {
      const invalidFields = Object.keys(updateData).filter(
        (field) => !SALES_EXECUTIVE_FIELDS.includes(field)
      );

      if (invalidFields.length > 0) {
        return res.status(403).json({
          success: false,
          message: `You are not allowed to update: ${invalidFields.join(", ")}`,
        });
      }
    }

    const filter = {
      _id: id,
      ...getLeadAccessFilter(req),
    };

    if (!isSalesExecutive && updateData.assignedSalesPerson === "") {
      updateData.assignedSalesPerson = undefined;
    }

    if (!isSalesExecutive && updateData.propertyType === "") {
      updateData.propertyType = undefined;
    }

    if (
      !isSalesExecutive &&
      updateData.assignedSalesPerson &&
      !mongoose.Types.ObjectId.isValid(updateData.assignedSalesPerson)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid Assigned Sales Person ID",
      });
    }

    if (updateData.estimatedProjectBudget === "") {
      updateData.estimatedProjectBudget = undefined;
    } else if (updateData.estimatedProjectBudget != null) {
      updateData.estimatedProjectBudget = Number(
        updateData.estimatedProjectBudget
      );

      if (!Number.isFinite(updateData.estimatedProjectBudget)) {
        return res.status(400).json({
          success: false,
          message: "Invalid estimated project budget",
        });
      }
    }

    if (updateData.requirements !== undefined) {
      const requirements = updateData.requirements;

      const requirementsError = validateRequirements(requirements);

      if (requirementsError) {
        return res.status(400).json({
          success: false,
          message: requirementsError,
        });
      }

      delete updateData.requirements;

      const numericRequirementFields = [
        "numberOfRooms",
        "areaSqFt",
        "customerBudget",
      ];

      Object.entries(requirements).forEach(([key, value]) => {
        if (numericRequirementFields.includes(key)) {
          value = value === "" || value == null ? undefined : Number(value);
        }

        updateData[`requirements.${key}`] = value;
      });
    }

    const lead = await Lead.findOneAndUpdate(
      filter,
      updateData,
      {
        new: true,
        runValidators: true,
      }
    ).populate("assignedSalesPerson", "name email role");

    if (!lead) {
      return res.status(404).json({
        success: false,
        message: "Lead not found or access denied",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Lead updated successfully",
      data: lead,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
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
    const assignee = await User.findOne({
      _id: assigneeId,
      isActive: true,
      role: { $in: ["Team Leader", "Sales Executive"] },
    })
      .select("name email role")
      .lean();

    if (!assignee) {
      return res.status(400).json({
        success: false,
        message: "Select an active Team Leader or Sales Executive",
      });
    }

    if ((await Lead.countDocuments(filter)) !== ids.length) {
      return res.status(404).json({
        success: false,
        message: "Some selected leads no longer exist. Refresh the leads and try again.",
      });
    }

    const { matchedCount } = await Lead.updateMany(
      filter,
      { $set: { assignedSalesPerson: assignee._id } },
      { runValidators: true }
    );

    if (matchedCount !== ids.length) {
      return res.status(409).json({
        success: false,
        message: `${matchedCount} of ${ids.length} leads were assigned. Refresh the leads before trying again.`,
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        assignedCount: matchedCount,
        assignedSalesPerson: assignee,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Unable to assign the selected leads",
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
  bulkAssignLeads,
  deleteLead,
};
