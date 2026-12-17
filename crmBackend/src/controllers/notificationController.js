const mongoose = require("mongoose");
const Notification = require("../models/Notification");

function badId(res) { return res.status(400).json({ success: false, message: "Invalid notification ID" }); }
function fail(res) { return res.status(500).json({ success: false, message: "Unable to process notifications" }); }

async function list(req, res) {
  try {
    const filter = { recipient: req.user.id, deletedAt: null };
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
    const data = await Notification.findOneAndUpdate({ _id: req.params.id, recipient: req.user.id, deletedAt: null, readAt: { $ne: null } }, { $set: { deletedAt: new Date() } }, { returnDocument: "after" }).lean();
    if (!data) return res.status(404).json({ success: false, message: "Read notification not found" });
    return res.json({ success: true });
  } catch { return fail(res); }
}
module.exports = { list, markRead, markAllRead, remove };
