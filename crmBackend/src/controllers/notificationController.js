const mongoose = require("mongoose");
const Notification = require("../models/Notification");
const Lead = require("../models/Lead");
const FollowUp = require("../models/FollowUp");
const Quotation = require("../models/Quotation");
const { loadLeadVisibility, leadVisibilityFilter } = require("../services/leadVisibility");

async function visibleToExecutive(notification, userId) {
  if (notification.recordType === "user") return true;
  let leadId = notification.recordId;
  let workspace = notification.assignmentWorkspace || null;
  if (notification.recordType === "followUp" || notification.recordType === "quotation") {
    const Model = notification.recordType === "followUp" ? FollowUp : Quotation;
    const record = await Model.findById(notification.recordId).select("leadId assignmentWorkspace").lean();
    if (!record) return false;
    leadId = record.leadId;
    workspace = record.assignmentWorkspace || null;
  }
  return Boolean(await Lead.exists({ _id: leadId, assignedSalesPerson: userId, assignmentWorkspace: workspace }));
}

async function canSee(notification, req, visibility) {
  if (notification.recordType === "user") return true;
  if (visibility.all) return req.user.role === "Sales Executive" ? visibleToExecutive(notification, req.user.id) : true;
  let leadId = notification.recordId;
  if (notification.recordType === "followUp" || notification.recordType === "quotation") {
    const Model = notification.recordType === "followUp" ? FollowUp : Quotation;
    const record = await Model.findById(notification.recordId).select("leadId").lean();
    if (!record) return false;
    leadId = record.leadId;
  }
  if (!await Lead.exists({ _id: leadId, ...leadVisibilityFilter(visibility) })) return false;
  return req.user.role === "Sales Executive" ? visibleToExecutive(notification, req.user.id) : true;
}

function badId(res) { return res.status(400).json({ success: false, message: "Invalid notification ID" }); }
function fail(res) { return res.status(500).json({ success: false, message: "Unable to process notifications" }); }

async function list(req, res) {
  try {
    const filter = { recipient: req.user.id, deletedAt: null };
    if (req.user.role !== "Admin") {
      const access = await loadLeadVisibility(req.user.id);
      if (!access) return res.status(403).json({ success: false, message: "Account is inactive or unavailable" });
      const all = await Notification.find(filter).sort({ createdAt: -1, _id: -1 }).lean();
      const visibility = await Promise.all(all.map((notification) => canSee(notification, req, access)));
      const visible = all.filter((_, index) => visibility[index]);
      const unreadCount = visible.filter((notification) => !notification.readAt).length;
      const data = (req.query.unread === "true" ? visible.filter((notification) => !notification.readAt) : visible).slice(0, 100);
      return res.json({ success: true, data, unreadCount });
    }
    const [data, unreadCount] = await Promise.all([
      Notification.find(req.query.unread === "true" ? { ...filter, readAt: null } : filter).sort({ createdAt: -1, _id: -1 }).limit(100).lean(),
      Notification.countDocuments({ ...filter, readAt: null }),
    ]);
    return res.json({ success: true, data, unreadCount });
  } catch { return fail(res); }
}
async function markRead(req, res) {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return badId(res);
  try {
    const filter = { _id: req.params.id, recipient: req.user.id, deletedAt: null };
    if (req.user.role !== "Admin") {
      const access = await loadLeadVisibility(req.user.id);
      if (!access) return res.status(403).json({ success: false, message: "Account is inactive or unavailable" });
      const candidate = await Notification.findOne(filter).lean();
      if (!candidate || !await canSee(candidate, req, access)) return res.status(404).json({ success: false, message: "Notification not found" });
    }
    const updated = await Notification.findOneAndUpdate({ ...filter, readAt: null }, { $set: { readAt: new Date() } }, { returnDocument: "after" }).lean();
    const data = updated || await Notification.findOne(filter).lean();
    if (!data) return res.status(404).json({ success: false, message: "Notification not found" });
    return res.json({ success: true, data });
  } catch { return fail(res); }
}
async function markAllRead(req, res) {
  try {
    await Notification.updateMany({ recipient: req.user.id, deletedAt: null, readAt: null }, { $set: { readAt: new Date() } });
    return res.json({ success: true });
  } catch { return fail(res); }
}
async function remove(req, res) {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return badId(res);
  try {
    if (req.user.role !== "Admin") {
      const access = await loadLeadVisibility(req.user.id);
      if (!access) return res.status(403).json({ success: false, message: "Account is inactive or unavailable" });
      const candidate = await Notification.findOne({ _id: req.params.id, recipient: req.user.id, deletedAt: null, readAt: { $ne: null } }).lean();
      if (!candidate || !await canSee(candidate, req, access)) return res.status(404).json({ success: false, message: "Read notification not found" });
    }
    const data = await Notification.findOneAndUpdate({ _id: req.params.id, recipient: req.user.id, deletedAt: null, readAt: { $ne: null } }, { $set: { deletedAt: new Date() } }, { returnDocument: "after" }).lean();
    if (!data) return res.status(404).json({ success: false, message: "Read notification not found" });
    return res.json({ success: true });
  } catch { return fail(res); }
}
module.exports = { list, markRead, markAllRead, remove };
