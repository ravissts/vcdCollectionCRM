const mongoose = require("mongoose");
const Lead = require("../models/Lead");
const User = require("../models/User");
const LeadWorkspaceArchive = require("../models/LeadWorkspaceArchive");

// A missing workspace cannot establish who produced the old data. Preserve it
// for Admin and atomically give the current assignee an empty workspace.
async function isolateLegacyLead(id, assignee) {
  await Lead.db.transaction(async (session) => {
    const lead = await Lead.findOne({ _id: id, assignedSalesPerson: assignee, assignmentWorkspace: null }).session(session).lean();
    if (!lead) return;
    await LeadWorkspaceArchive.create([{ leadId: lead._id, assignedSalesPerson: lead.assignedSalesPerson, assignmentWorkspace: null, snapshot: lead }], { session });
    await Lead.updateOne({ _id: lead._id, assignedSalesPerson: assignee, assignmentWorkspace: null }, {
      $set: { assignmentWorkspace: new mongoose.Types.ObjectId(), leadStatus: "Assigned" },
      $unset: { remarks: 1, requirements: 1, requirementDescription: 1, requirementDescriptionI18n: 1, expectedStartDate: 1, projectType: 1 },
    }, { session });
  });
}

async function ensureLegacyWorkspaces(req, res, next) {
  try {
    if (!mongoose.isObjectIdOrHexString(req.user?.id)) return res.status(401).json({ success: false, message: "Invalid account" });
    const user = await User.findOne({ _id: req.user.id, isActive: true }).select("role").lean();
    if (!user) return res.status(403).json({ success: false, message: "Account is inactive or unavailable" });
    req.user = { id: user._id, role: user.role };
    if (["Sales Executive", "Team Leader"].includes(user.role)) {
      const leads = await Lead.find({ assignedSalesPerson: user._id, assignmentWorkspace: null }).select("_id").lean();
      for (const lead of leads) await isolateLegacyLead(lead._id, user._id);
    }
    return next();
  } catch {
    return res.status(503).json({ success: false, message: "Lead workspace is temporarily unavailable" });
  }
}

module.exports = { ensureLegacyWorkspaces, isolateLegacyLead };
