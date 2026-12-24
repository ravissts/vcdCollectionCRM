
const mongoose = require("mongoose");

const followUpSchema = new mongoose.Schema(
  {
    // Follow-up kis lead se related hai
    leadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Lead",
      required: [true, "Lead is required"],
    },

    assignmentWorkspace: { type: mongoose.Schema.Types.ObjectId, default: null },

    // Follow-up create karne wala Sales Executive
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Sales Executive is required"],
    },

    followUpDate: {
      type: Date,
      required: [true, "Follow-up date is required"],
    },

    followUpTime: {
      type: String,
      required: [true, "Follow-up time is required"],
      trim: true,
    },

    followUpType: {
      type: String,
      enum: ["Call", "WhatsApp", "Email", "Meeting", "Site Visit"],
      required: [true, "Follow-up type is required"],
    },

    discussionNotes: {
      type: String,
      trim: true,
      required: [true, "Discussion notes are required"],
    },

    nextFollowUpDate: {
      type: Date,
      default: null,
    },

    status: {
      type: String,
      enum: ["Pending", "Completed", "Rescheduled", "Missed"],
      default: "Pending",
    },
  },
  {
    timestamps: true,
  }
);

// Fast lookup by lead and creator
followUpSchema.index({ leadId: 1, createdAt: -1 });
followUpSchema.index({ createdBy: 1, followUpDate: 1 });

const FollowUp = mongoose.model("FollowUp", followUpSchema);

module.exports = FollowUp;
