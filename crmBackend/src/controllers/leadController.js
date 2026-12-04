
const mongoose = require("mongoose");
const Lead = require("../models/Lead");

// Create Lead
const createLead = async (req, res) => {
  try {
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

    // Validate Requirements Object
    if (
      requirements !== undefined &&
      (typeof requirements !== "object" || requirements === null || Array.isArray(requirements))
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid lead requirements",
      });
    }

    // Validate Assigned Sales Person ID if provided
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

      // Save Customer Interior Requirements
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
    const leads = await Lead.find()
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
    const lead = await Lead.findById(req.params.id)
      .populate("assignedSalesPerson", "name email role");

    if (!lead) {
      return res.status(404).json({
        success: false,
        message: "Lead not found",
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

    const updateData = { ...req.body };

    if (updateData.assignedSalesPerson === "") {
      updateData.assignedSalesPerson = undefined;
    }

    if (updateData.propertyType === "") {
      updateData.propertyType = undefined;
    }

    if (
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
    }

    // Update only the supplied requirement fields.
    // This preserves other requirement fields during a partial update.
    if (updateData.requirements !== undefined) {
      const requirements = updateData.requirements;

      if (
        typeof requirements !== "object" ||
        requirements === null ||
        Array.isArray(requirements)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid lead requirements",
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

    const lead = await Lead.findByIdAndUpdate(id, updateData, {
      new: true,
      runValidators: true,
    }).populate("assignedSalesPerson", "name email role");

    if (!lead) {
      return res.status(404).json({
        success: false,
        message: "Lead not found",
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

// Delete Lead
const deleteLead = async (req, res) => {
  try {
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
  deleteLead,
};
