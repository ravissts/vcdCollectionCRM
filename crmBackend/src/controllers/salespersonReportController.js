const mongoose = require("mongoose");
const User = require("../models/User");
const Lead = require("../models/Lead");
const LeadActivity = require("../models/LeadActivity");

async function getSalespersonReportDetail(req, res) {
  if (req.user.role !== "Admin") return res.status(403).json({ success: false, message: "Admin access required" });
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(400).json({ success: false, message: "Invalid member ID" });
  try {
    const memberId = new mongoose.Types.ObjectId(req.params.id);
    const member = await User.findOne({ _id: memberId, role: { $ne: "Admin" } }).select("name email mobile department role isActive").lean();
    if (!member) return res.status(404).json({ success: false, message: "Member not found" });
    const leads = await Lead.find({ $expr: { $eq: [{ $convert: { input: "$assignedSalesPerson", to: "objectId", onError: null, onNull: null } }, memberId] } })
      .select("leadNumber customerName mobileNumber leadStatus expectedStartDate").sort({ createdAt: -1 }).lean();
    const activities = await LeadActivity.find({ leadId: { $in: leads.map((lead) => lead._id) }, action: "LEAD_ASSIGNED", changes: { $elemMatch: { field: "assignedSalesPerson", newValue: String(memberId) } } })
      .select("leadId createdAt").sort({ createdAt: -1, _id: -1 }).lean();
    const dates = new Map();
    for (const activity of activities) if (!dates.has(String(activity.leadId))) dates.set(String(activity.leadId), activity.createdAt);
    return res.json({ success: true, data: { member, leads: leads.map((lead) => ({ ...lead, assignmentDate: dates.get(String(lead._id)) || null })) } });
  } catch {
    return res.status(500).json({ success: false, message: "Unable to load salesperson report details" });
  }
}

module.exports = { getSalespersonReportDetail };
