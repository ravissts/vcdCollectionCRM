
const mongoose = require("mongoose");
const FollowUp = require("../models/FollowUp");
const Lead = require("../models/Lead");
const LeadActivity = require("../models/LeadActivity");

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

const allowedUpdateFields = [
  "followUpDate",
  "followUpTime",
  "followUpType",
  "discussionNotes",
  "nextFollowUpDate",
  "status",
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

// Normalize values for activity comparison
const normalizeActivityValue = (value) => {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (value?._id) {
    return String(value._id);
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

// Build old/new value changes
const buildFollowUpChanges = (previous, updated, fields) => {
  return fields.flatMap((field) => {
    const oldValue = normalizeActivityValue(previous[field]);
    const newValue = normalizeActivityValue(updated[field]);

    if (JSON.stringify(oldValue) === JSON.stringify(newValue)) {
      return [];
    }

    return [
      {
        field,
        oldValue,
        newValue,
      },
    ];
  });
};

// Create Lead Activity
const createLeadActivity = async (
  session,
  leadId,
  performedBy,
  action,
  description,
  changes = [],
  assignmentWorkspace = null
) => {
  await LeadActivity.create(
    [
      {
        leadId,
        performedBy,
        action,
        description,
        changes,
        assignmentWorkspace,
      },
    ],
    { session }
  );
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
      const followUps = await FollowUp.aggregate([
        { $lookup: { from: Lead.collection.name, localField: "leadId", foreignField: "_id", as: "lead" } },
        { $unwind: "$lead" },
        { $match: { "lead.assignedSalesPerson": new mongoose.Types.ObjectId(req.user.id), $expr: { $eq: [{ $ifNull: ["$assignmentWorkspace", null] }, { $ifNull: ["$lead.assignmentWorkspace", null] }] } } },
        { $lookup: { from: "users", localField: "createdBy", foreignField: "_id", as: "creator" } },
        { $set: { leadId: { _id: "$lead._id", leadNumber: "$lead.leadNumber", customerName: "$lead.customerName", mobileNumber: "$lead.mobileNumber", assignedSalesPerson: "$lead.assignedSalesPerson" }, createdBy: { $let: { vars: { user: { $arrayElemAt: ["$creator", 0] } }, in: { _id: "$$user._id", name: "$$user.name", email: "$$user.email", role: "$$user.role" } } } } },
        { $project: { lead: 0, creator: 0 } },
        { $sort: { followUpDate: 1, followUpTime: 1 } },
      ]).readConcern("snapshot");
      return res.status(200).json({ success: true, totalFollowUps: followUps.length, data: followUps });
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
        assignmentWorkspace: followUp.assignmentWorkspace || null,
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

// Admins and assigned Sales Executives can create follow-ups
const createFollowUp = async (req, res) => {
  let session;

  try {
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "Only Admin or Sales Executive can create follow-ups",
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

    if (followUpType === "Site Visit" && req.user.role !== "Admin" && req.followUpPermissions?.scheduleSiteVisit !== true) {
      return res.status(403).json({ success: false, message: "Site visit scheduling permission required" });
    }

    if (
      !leadId ||
      !followUpDate ||
      !followUpTime ||
      !followUpType ||
      typeof discussionNotes !== "string" ||
      !discussionNotes.trim()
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

    session = await mongoose.startSession();

    let createdFollowUp;

    await session.withTransaction(async () => {
      const assignedLead = await Lead.findOneAndUpdate({
        _id: leadId,
        ...(req.user.role !== "Admin" ? { assignedSalesPerson: req.user.id } : {}),
      }, { $inc: { __v: 1 } }, { session, timestamps: false, returnDocument: "after" })
        .select("_id assignmentWorkspace")
        .session(session);

      if (!assignedLead) {
        const error = new Error(
          "You can only create follow-ups for your assigned leads"
        );
        error.status = 403;
        throw error;
      }

      const [followUp] = await FollowUp.create(
        [
          {
            leadId,
            assignmentWorkspace: assignedLead.assignmentWorkspace || null,
            createdBy: req.user.id,
            followUpDate,
            followUpTime,
            followUpType,
            discussionNotes: discussionNotes.trim(),
            nextFollowUpDate: nextFollowUpDate || null,
          },
        ],
        { session }
      );

      await createLeadActivity(
        session,
        leadId,
        req.user.id,
        "FOLLOW_UP_CREATED",
        `${followUpType} follow-up created. ${discussionNotes.trim()}`,
        [],
        assignedLead.assignmentWorkspace || null
      );

      createdFollowUp = followUp;
    });

    return res.status(201).json({
      success: true,
      message: "Follow-Up created successfully",
      data: createdFollowUp,
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(error.status || 500).json({
      success: false,
      message: error.message,
    });
  } finally {
    if (session) {
      await session.endSession();
    }
  }
};

// Admins and eligible Sales Executives can update follow-ups
const updateFollowUp = async (req, res) => {
  let session;

  try {
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "Only Admin or Sales Executive can update follow-ups",
      });
    }

    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Follow-Up ID",
      });
    }

    if (
      !req.body ||
      typeof req.body !== "object" ||
      Array.isArray(req.body)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid follow-up update data",
      });
    }

    const invalidFields = Object.keys(req.body).filter(
      (field) => !allowedUpdateFields.includes(field)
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
      Object.hasOwn(req.body, "followUpDate") &&
      (
        !req.body.followUpDate ||
        Number.isNaN(new Date(req.body.followUpDate).getTime())
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid follow-up date",
      });
    }

    if (
      Object.hasOwn(req.body, "followUpTime") &&
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(req.body.followUpTime)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid follow-up time. Use HH:mm format",
      });
    }

    if (
      Object.hasOwn(req.body, "followUpType") &&
      !followUpTypes.includes(req.body.followUpType)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid follow-up type",
      });
    }

    if (
      Object.hasOwn(req.body, "status") &&
      !followUpStatuses.includes(req.body.status)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid follow-up status",
      });
    }

    if (
      Object.hasOwn(req.body, "discussionNotes") &&
      (
        typeof req.body.discussionNotes !== "string" ||
        !req.body.discussionNotes.trim()
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Discussion notes cannot be empty",
      });
    }

    if (
      Object.hasOwn(req.body, "nextFollowUpDate") &&
      req.body.nextFollowUpDate !== null &&
      req.body.nextFollowUpDate !== "" &&
      Number.isNaN(new Date(req.body.nextFollowUpDate).getTime())
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid next follow-up date",
      });
    }

    const updateData = { ...req.body };

    if (Object.hasOwn(updateData, "discussionNotes")) {
      updateData.discussionNotes = updateData.discussionNotes.trim();
    }

    if (
      updateData.nextFollowUpDate === "" ||
      updateData.nextFollowUpDate === null
    ) {
      updateData.nextFollowUpDate = null;
    }

    session = await mongoose.startSession();

    let updatedFollowUp;

    await session.withTransaction(async () => {
      const followUp = await FollowUp.findOne({
        _id: id,
        ...(req.user.role !== "Admin" ? { createdBy: req.user.id } : {}),
      }).session(session);

      if (!followUp) {
        const error = new Error(
          "Follow-Up not found or access denied"
        );
        error.status = 404;
        throw error;
      }

      const nextType = updateData.followUpType ?? followUp.followUpType;
      const scheduleChanged = ["followUpType", "followUpDate", "followUpTime", "nextFollowUpDate"].some((field) => Object.hasOwn(updateData, field) && valuesAreDifferent(followUp[field], field.toLowerCase().includes("date") && updateData[field] ? new Date(updateData[field]) : updateData[field])) || (updateData.status === "Rescheduled" && followUp.status !== "Rescheduled");
      if (req.user.role !== "Admin" && (followUp.followUpType === "Site Visit" || nextType === "Site Visit") && scheduleChanged && req.followUpPermissions?.scheduleSiteVisit !== true) {
        const error = new Error("Site visit scheduling permission required");
        error.status = 403;
        throw error;
      }

      const assignedLead = await Lead.findOneAndUpdate({
        _id: followUp.leadId,
        ...(req.user.role !== "Admin" ? { assignedSalesPerson: req.user.id, assignmentWorkspace: followUp.assignmentWorkspace || null } : {}),
      }, { $inc: { __v: 1 } }, { session, timestamps: false, returnDocument: "after" })
        .select("_id")
        .session(session);

      if (!assignedLead) {
        const error = new Error(
          "You can only update follow-ups for your assigned leads"
        );
        error.status = 403;
        throw error;
      }

      const previous = {};

      allowedUpdateFields.forEach((field) => {
        previous[field] = followUp[field];
      });

      Object.assign(followUp, updateData);

      await followUp.save({ session });

      const changes = buildFollowUpChanges(
        previous,
        followUp,
        allowedUpdateFields
      );

      const changedFields = changes.map((change) => change.field);

      const statusChanged = changedFields.includes("status");
      const dateChanged = changedFields.includes("followUpDate");
      const timeChanged = changedFields.includes("followUpTime");

      const completedNow =
        statusChanged && followUp.status === "Completed";

      const rescheduledNow =
        (statusChanged && followUp.status === "Rescheduled") ||
        dateChanged ||
        timeChanged;

      if (changes.length) {
        let action = "FOLLOW_UP_UPDATED";
        let description = "Follow-up details updated";

        if (completedNow) {
          action = "FOLLOW_UP_COMPLETED";
          description = `${followUp.followUpType} follow-up marked as completed`;
        } else if (rescheduledNow) {
          action = "FOLLOW_UP_RESCHEDULED";
          description = "Follow-up date or time rescheduled";
        }

        await createLeadActivity(
          session,
          followUp.leadId,
          req.user.id,
          action,
          description,
          changes,
          followUp.assignmentWorkspace || null
        );

        // Record actual completed customer interactions.
        // Creating a follow-up alone does not mean the customer was contacted.
        const customerContactTypes = [
          "Call",
          "WhatsApp",
          "Email",
          "Meeting",
        ];

        if (
          completedNow &&
          customerContactTypes.includes(followUp.followUpType)
        ) {
          await createLeadActivity(
            session,
            followUp.leadId,
            req.user.id,
            "CUSTOMER_CONTACTED",
            `Customer contacted through ${followUp.followUpType}. ${followUp.discussionNotes}`,
            changes.filter((change) =>
              [
                "followUpType",
                "discussionNotes",
                "followUpDate",
                "followUpTime",
                "status",
              ].includes(change.field)
            ),
            followUp.assignmentWorkspace || null
          );
        }
      }

      updatedFollowUp = followUp;
    });

    return res.status(200).json({
      success: true,
      message: "Follow-Up updated successfully",
      data: updatedFollowUp,
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(error.status || 500).json({
      success: false,
      message: error.message,
    });
  } finally {
    if (session) {
      await session.endSession();
    }
  }
};

module.exports = {
  createFollowUp,
  getAllFollowUps,
  getSingleFollowUp,
  updateFollowUp,
};
