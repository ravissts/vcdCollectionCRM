const Notification = require("../models/Notification");
const User = require("../models/User");

async function notifyAdmins(event) {
  await Notification.init();
  const admins = await User.find({ role: "Admin", isActive: true }).select("_id").lean();
  if (!admins.length) return;
  const operations = admins.map(({ _id }) => ({
    updateOne: {
      filter: { recipient: _id, eventKey: event.eventKey },
      update: { $setOnInsert: { ...event, recipient: _id } },
      upsert: true,
    },
  }));
  try {
    await Notification.bulkWrite(operations, { ordered: false });
  } catch (error) {
    // Concurrent workers can attempt the same uniquely indexed event at once.
    if (!error.writeErrors?.length || error.writeErrors.some((entry) => entry.code !== 11000)) throw error;
  }
}
async function notifyFollowUpRecipients(event, assignedSalesPerson) {
  await ensureTransactionalIndexes();
  const roles = [{ role: "Admin" }];
  if (assignedSalesPerson) roles.push({ _id: assignedSalesPerson, role: "Sales Executive" });
  const recipients = await User.find({ isActive: true, $or: roles }).select("_id").lean();
  if (!recipients.length) return;
  const operations = recipients.map(({ _id }) => {
    const recipientKey = `${event.eventKey}:recipient:${_id}`;
    return { updateOne: {
      // Recognize pre-existing Admin reminders without creating a second notification.
      filter: { recipient: _id, eventKey: { $in: [event.eventKey, recipientKey] } },
      update: { $setOnInsert: { ...event, eventKey: recipientKey, recipient: _id } },
      upsert: true,
    } };
  });
  try {
    await Notification.bulkWrite(operations, { ordered: false });
  } catch (error) {
    if (!error.writeErrors?.length || error.writeErrors.some((entry) => entry.code !== 11000)) throw error;
  }
}
async function notifyQuotationRejected(event, submitterId, session) {
  const recipients = await User.find({ isActive: true, $or: [{ role: "Admin" }, { _id: submitterId, role: "Sales Executive" }] }).select("_id").session(session).lean();
  if (!recipients.length) return;
  const operations = recipients.map(({ _id }) => ({ updateOne: {
    filter: { recipient: _id, eventKey: event.eventKey },
    update: { $setOnInsert: { ...event, recipient: _id } },
    upsert: true,
  } }));
  await Notification.bulkWrite(operations, { ordered: true, session });
}
let transactionalIndexReady;
async function ensureTransactionalIndexes() {
  if (!transactionalIndexReady) transactionalIndexReady = Notification.createIndexes().catch((error) => { transactionalIndexReady = null; throw error; });
  await transactionalIndexReady;
}
async function notifyAdminsInTransaction(events, session) {
  if (!events.length) return;
  await ensureTransactionalIndexes();
  const admins = await User.find({ role: "Admin", isActive: true }).select("_id").session(session).lean();
  if (!admins.length) return;
  const operations = events.flatMap((event) => admins.map(({ _id }) => ({ updateOne: {
    filter: { recipient: _id, eventKey: event.eventKey },
    update: { $setOnInsert: { ...event, recipient: _id } },
    upsert: true,
  } })));
  await Notification.bulkWrite(operations, { ordered: true, session });
}
async function notifySalesExecutiveInTransaction(events, recipientId, session) {
  if (!events.length || !recipientId) return;
  await ensureTransactionalIndexes();
  const recipient = await User.findOne({ _id: recipientId, role: "Sales Executive", isActive: true }).select("_id").session(session).lean();
  if (!recipient) return;
  const operations = events.map((event) => ({ updateOne: {
    filter: { recipient: recipient._id, eventKey: event.eventKey },
    update: { $setOnInsert: { ...event, recipient: recipient._id } },
    upsert: true,
  } }));
  await Notification.bulkWrite(operations, { ordered: true, session });
}
module.exports = { notifyAdmins, notifyFollowUpRecipients, notifyQuotationRejected, notifyAdminsInTransaction, notifySalesExecutiveInTransaction, ensureNotificationIndexes: ensureTransactionalIndexes };
