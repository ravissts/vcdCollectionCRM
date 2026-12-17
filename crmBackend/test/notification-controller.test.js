const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Notification = require("../src/models/Notification");
const controller = require("../src/controllers/notificationController");
const reply = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });
const query = (value) => ({ sort() { return this; }, limit() { return this; }, lean: async () => value });

test("listing scopes unread counts and data to the recipient", async (t) => {
  const id = new mongoose.Types.ObjectId();
  t.mock.method(Notification, "find", (filter) => { assert.equal(filter.recipient, id); assert.equal(filter.readAt, null); return query([]); });
  t.mock.method(Notification, "countDocuments", async (filter) => { assert.equal(filter.recipient, id); assert.equal(filter.readAt, null); return 3; });
  const res = reply(); await controller.list({ user: { id }, query: { unread: "true" } }, res);
  assert.equal(res.body.unreadCount, 3);
});

test("delete requires read status and recipient ownership", async (t) => {
  const id = new mongoose.Types.ObjectId(); const recipient = new mongoose.Types.ObjectId();
  t.mock.method(Notification, "findOneAndUpdate", (filter) => { assert.equal(filter.recipient, recipient); assert.deepEqual(filter.readAt, { $ne: null }); assert.equal(filter.deletedAt, null); return query(null); });
  const res = reply(); await controller.remove({ user: { id: recipient }, params: { id: String(id) } }, res);
  assert.equal(res.code, 404);
});

test("mark all read is scoped to unread notifications for the recipient", async (t) => {
  const id = new mongoose.Types.ObjectId();
  t.mock.method(Notification, "updateMany", async (filter) => { assert.equal(filter.recipient, id); assert.equal(filter.readAt, null); assert.equal(filter.deletedAt, null); });
  const res = reply(); await controller.markAllRead({ user: { id } }, res); assert.equal(res.body.success, true);
});
