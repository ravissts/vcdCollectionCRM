
const mongoose = require("mongoose");
const FollowUp = require("../models/FollowUp");
const Lead = require("../models/Lead");

const allowedRoles = ["Admin", "Team Leader", "Sales Executive"];

const followUpTypes = [
  "Call",
  "WhatsApp",
  "Email",
  "Meeting",
  "Site Visit",
];

const followUpStatuses = [
  "Pending",
  "Completed",
  "Rescheduled",
  "Missed",
];

// Get role-wise assigned leads
const getFollowUpLeadFilter = (req) => {
  if (req.user.role === "Admin") {
    return {};
  }

  return {
    assignedSalesPerson: req.user.id,
  };
};

// Get All Follow-Ups
const getAllFollowUps = async (req, res) => {
  try {
    const role = req.user.role;

    if (!allowedRoles.includes(role)) {
      return res.status(403).json({
        success: false,
        message: "Access denied",
      });
    }

    let filter = {};

    if (role !== "Admin") {
      const leads = await Lead.find(
        getFollowUpLeadFilter(req)
      ).select("_id");

      const leadIds = leads.map((lead) => lead._id);

      filter.leadId = { $in: leadIds };
    }

    const followUps = await FollowUp.find(filter)
      .populate(
        "leadId",
        "leadNumber customerName mobileNumber assignedSalesPerson"
      )
      .populate("createdBy", "name email role")
      .sort({ followUpDate: 1, followUpTime: 1 });

    return res.status(200).json({
      success: true,
      totalFollowUps: followUps.length,
      data: followUps,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Get Single Follow-Up
const getSingleFollowUp = async (req, res) => {
  try {
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "Access denied",
      });
    }

    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Follow-Up ID",
      });
    }

    const followUp = await FollowUp.findById(id)
      .populate(
        "leadId",
        "leadNumber customerName mobileNumber assignedSalesPerson"
      )
      .populate("createdBy", "name email role");

    if (!followUp) {
      return res.status(404).json({
        success: false,
        message: "Follow-Up not found",
      });
    }

    if (req.user.role !== "Admin") {
      if (!followUp.leadId) {
        return res.status(404).json({
          success: false,
          message: "Linked Lead not found",
        });
      }

      const assignedLead = await Lead.exists({
        _id: followUp.leadId._id,
        assignedSalesPerson: req.user.id,
      });

      if (!assignedLead) {
        return res.status(403).json({
          success: false,
          message: "You are not allowed to view this follow-up",
        });
      }
    }

    return res.status(200).json({
      success: true,
      data: followUp,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Create Follow-Up - Sales Executive Only
const createFollowUp = async (req, res) => {
  try {
    if (req.user.role !== "Sales Executive") {
      return res.status(403).json({
        success: false,
        message: "Only Sales Executive can create follow-ups",
      });
    }

    const {
      leadId,
      followUpDate,
      followUpTime,
      followUpType,
      discussionNotes,
      nextFollowUpDate,
    } = req.body;

    if (
      !leadId ||
      !followUpDate ||
      !followUpTime ||
      !followUpType ||
      !discussionNotes?.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required follow-up details",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(leadId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Lead ID",
      });
    }

    if (Number.isNaN(new Date(followUpDate).getTime())) {
      return res.status(400).json({
        success: false,
        message: "Invalid follow-up date",
      });
    }

    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(followUpTime)) {
      return res.status(400).json({
        success: false,
        message: "Invalid follow-up time. Use HH:mm format",
      });
    }

    if (!followUpTypes.includes(followUpType)) {
      return res.status(400).json({
        success: false,
        message: "Invalid follow-up type",
      });
    }

    if (
      nextFollowUpDate &&
      Number.isNaN(new Date(nextFollowUpDate).getTime())
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid next follow-up date",
      });
    }

    const assignedLead = await Lead.findOne({
      _id: leadId,
      assignedSalesPerson: req.user.id,
    });

    if (!assignedLead) {
      return res.status(403).json({
        success: false,
        message: "You can only create follow-ups for your assigned leads",
      });
    }

    const followUp = await FollowUp.create({
      leadId,
      createdBy: req.user.id,
      followUpDate,
      followUpTime,
      followUpType,
      discussionNotes: discussionNotes.trim(),
      nextFollowUpDate: nextFollowUpDate || null,
    });

    return res.status(201).json({
      success: true,
      message: "Follow-Up created successfully",
      data: followUp,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Update / Reschedule Follow-Up - Sales Executive Only
const updateFollowUp = async (req, res) => {
  try {
    if (req.user.role !== "Sales Executive") {
      return res.status(403).json({
        success: false,
        message: "Only Sales Executive can update follow-ups",
      });
    }

    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Follow-Up ID",
      });
    }

    const allowedFields = [
      "followUpDate",
      "followUpTime",
      "followUpType",
      "discussionNotes",
      "nextFollowUpDate",
      "status",
    ];

    const invalidFields = Object.keys(req.body).filter(
      (field) => !allowedFields.includes(field)
    );

    if (invalidFields.length > 0) {
      return res.status(403).json({
        success: false,
        message: `You cannot update: ${invalidFields.join(", ")}`,
      });
    }

    if (Object.keys(req.body).length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide details to update",
      });
    }

    if (
      req.body.followUpDate &&
      Number.isNaN(new Date(req.body.followUpDate).getTime())
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid follow-up date",
      });
    }

    if (
      req.body.followUpTime &&
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(req.body.followUpTime)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid follow-up time. Use HH:mm format",
      });
    }

    if (
      req.body.followUpType &&
      !followUpTypes.includes(req.body.followUpType)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid follow-up type",
      });
    }

    if (
      req.body.status &&
      !followUpStatuses.includes(req.body.status)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid follow-up status",
      });
    }

    if (
      req.body.discussionNotes !== undefined &&
      !req.body.discussionNotes.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Discussion notes cannot be empty",
      });
    }

    if (
      req.body.nextFollowUpDate &&
      Number.isNaN(new Date(req.body.nextFollowUpDate).getTime())
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid next follow-up date",
      });
    }

    const followUp = await FollowUp.findOne({
      _id: id,
      createdBy: req.user.id,
    });

    if (!followUp) {
      return res.status(404).json({
        success: false,
        message: "Follow-Up not found or access denied",
      });
    }

    const assignedLead = await Lead.exists({
      _id: followUp.leadId,
      assignedSalesPerson: req.user.id,
    });

    if (!assignedLead) {
      return res.status(403).json({
        success: false,
        message: "You can only update follow-ups for your assigned leads",
      });
    }

    Object.assign(followUp, req.body);

    await followUp.save();

    return res.status(200).json({
      success: true,
      message: "Follow-Up updated successfully",
      data: followUp,
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

module.exports = {
  createFollowUp,
  getAllFollowUps,
  getSingleFollowUp,
  updateFollowUp,
};
