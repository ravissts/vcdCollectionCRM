const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const visibilityService = require("../src/services/leadVisibility");
const Notification = require("../src/models/Notification");
const Lead = require("../src/models/Lead");
const response = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });

test("related lead routes deny users without visibility to their assigned leads", async (t) => {
  const id = new mongoose.Types.ObjectId(); let access = { actor: { _id: id, role: "Sales Executive" }, all: false, assigneeIds: [] };
  t.mock.method(visibilityService, "loadLeadVisibility", async () => access);
  const path = require.resolve("../src/middleware/leadVisibility"); delete require.cache[path]; t.after(() => delete require.cache[path]);
  const { requireOwnLeadVisibility } = require(path);
  let calls = 0; const req = { user: { id, role: "Admin" } }; let res = response();
  await requireOwnLeadVisibility(req, res, () => calls++); assert.equal(res.code, 403); assert.equal(calls, 0);
  access.assigneeIds = [id]; res = response(); await requireOwnLeadVisibility(req, res, () => calls++); assert.equal(calls, 1); assert.equal(req.user.role, "Sales Executive");
  access.assigneeIds = []; access.all = true; await requireOwnLeadVisibility(req, response(), () => calls++); assert.equal(calls, 2);
  access = null; res = response(); await requireOwnLeadVisibility(req, res, () => calls++); assert.equal(res.code, 403);
});

test("notifications do not reveal assigned lead data after visibility is revoked", async (t) => {
  const userId = new mongoose.Types.ObjectId(); const leadId = new mongoose.Types.ObjectId(); let allowed = false;
  t.mock.method(visibilityService, "loadLeadVisibility", async () => ({ actor: { _id: userId, role: "Sales Executive" }, all: false, assigneeIds: allowed ? [userId] : [] }));
  t.mock.method(Notification, "find", () => ({ sort() { return this; }, lean: async () => [{ _id: new mongoose.Types.ObjectId(), recordType: "lead", recordId: leadId, readAt: null }, { _id: new mongoose.Types.ObjectId(), recordType: "user", recordId: userId, readAt: null }] }));
  t.mock.method(Lead, "exists", async (filter) => filter.$expr ? filter.$expr.$in[1].length > 0 : true);
  const path = require.resolve("../src/controllers/notificationController"); delete require.cache[path]; t.after(() => delete require.cache[path]);
  const controller = require(path); const req = { user: { id: userId, role: "Sales Executive" }, query: {} };
  let res = response(); await controller.list(req, res); assert.equal(res.body.data.length, 1); assert.equal(res.body.data[0].recordType, "user");
  allowed = true; res = response(); await controller.list(req, res); assert.equal(res.body.data.length, 2);
});
