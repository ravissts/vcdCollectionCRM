const mongoose = require("mongoose");

const archiveSchema = new mongoose.Schema({
  leadId: { type: mongoose.Schema.Types.ObjectId, ref: "Lead", required: true, index: true },
  assignmentWorkspace: { type: mongoose.Schema.Types.ObjectId, default: null },
  assignedSalesPerson: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  snapshot: { type: mongoose.Schema.Types.Mixed, required: true },
}, { timestamps: true });

module.exports = mongoose.model("LeadWorkspaceArchive", archiveSchema);
