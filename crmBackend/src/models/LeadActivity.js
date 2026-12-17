
const mongoose = require("mongoose");

const leadActivitySchema = new mongoose.Schema(
  {
    leadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Lead",
      required: true,
      index: true,
    },

    assignmentWorkspace: { type: mongoose.Schema.Types.ObjectId, default: null },

    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    action: {
      type: String,
      enum: [
        // Existing Lead activities
        "LEAD_CREATED",
        "LEAD_UPDATED",
        "LEAD_ASSIGNED",
        "LEAD_DELETED",

        // Customer interaction
        "CUSTOMER_CONTACTED",

        // Requirements
        "REQUIREMENT_UPDATED",

        // Site Visit
        "SITE_VISIT_SCHEDULED",
        "SITE_VISIT_COMPLETED",
        "SITE_VISIT_RESCHEDULED",

        // Estimate and Quotation
        "ESTIMATE_ADDED",
        "ESTIMATE_UPDATED",
        "QUOTATION_CREATED",
        "QUOTATION_UPDATED",

        // Review and Approval
        "TEAM_LEADER_REVIEWED",
        "QUOTE_APPROVED",

        // Follow-Up
        "FOLLOW_UP_CREATED",
        "FOLLOW_UP_UPDATED",
        "FOLLOW_UP_COMPLETED",
        "FOLLOW_UP_RESCHEDULED",

        // Final Lead Status
        "LEAD_WON",
        "LEAD_LOST",
        "LEAD_ON_HOLD",
      ],
      required: true,
    },

    changes: [
      {
        field: {
          type: String,
          required: true,
        },

        oldValue: {
          type: mongoose.Schema.Types.Mixed,
          default: null,
        },

        newValue: {
          type: mongoose.Schema.Types.Mixed,
          default: null,
        },
      },
    ],

    description: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

leadActivitySchema.index({ leadId: 1, createdAt: -1 });

const LeadActivity = mongoose.model(
  "LeadActivity",
  leadActivitySchema
);

module.exports = LeadActivity;
