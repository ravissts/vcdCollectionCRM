const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const permissions = require("../src/services/leadAssignmentPermissions");
const User = require("../src/models/User");
const Role = require("../src/models/Role");
const Lead = require("../src/models/Lead");
const Activity = require("../src/models/LeadActivity");
const Archive = require("../src/models/LeadWorkspaceArchive");
const events = require("../src/services/notificationEvents");
const response = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });

test("single and bulk assignment enforce corresponding permissions and current scope", async (t) => {
  const actor = new mongoose.Types.ObjectId(); const id = new mongoose.Types.ObjectId(); const previousAssignee = new mongoose.Types.ObjectId(); const target = new mongoose.Types.ObjectId();
  let access = { id: actor, role: "Team Leader", admin: false, permissions: {} };
  let oldAssignee = null; let writes = 0; let scopeAllowed = true;
  t.mock.method(permissions, "loadAssignmentAccess", async () => access);
  t.mock.method(permissions, "assignmentScope", async () => scopeAllowed ? {} : { assignedSalesPerson: new mongoose.Types.ObjectId() });
  const path = require.resolve("../src/controllers/leadController"); delete require.cache[path]; t.after(() => { delete require.cache[path]; });
  const controller = require(path);
  t.mock.method(events, "ensureNotificationIndexes", async () => {});
  t.mock.method(events, "notifyAdminsInTransaction", async () => {});
  t.mock.method(events, "notifySalesExecutiveInTransaction", async () => {});
  t.mock.method(Lead.db, "transaction", async (fn) => fn({}));
  t.mock.method(User, "findOne", () => ({ select() { return this; }, session() { return this; }, lean: async () => ({ _id: target, name: "Target", role: "Sales Executive" }) }));
  const previous = () => ({ _id: id, assignedSalesPerson: oldAssignee, leadStatus: "Assigned", customerName: "Customer", toObject() { return { _id: id }; } });
  t.mock.method(Lead, "findOne", filter => ({ session: async () => filter.assignedSalesPerson && !scopeAllowed ? null : previous() }));
  t.mock.method(Lead, "findOneAndUpdate", async (_filter, update) => { writes++; return { ...previous(), ...update.$set, populate: async function () { return this; } }; });
  t.mock.method(Archive, "create", async () => []);
  t.mock.method(Activity, "create", async ([record]) => [{ ...record, _id: new mongoose.Types.ObjectId() }]);
  t.mock.method(Lead, "find", filter => ({ session() { return this; }, lean: async () => (filter.assignedSalesPerson || filter.$and?.[0]?.assignedSalesPerson) && !scopeAllowed ? [] : [previous()] }));
  t.mock.method(Lead, "updateMany", async () => { writes++; return { matchedCount: 1 }; });
  t.mock.method(Lead, "updateOne", async () => ({ matchedCount: 1 }));
  t.mock.method(Activity, "insertMany", async records => records.map(record => ({ ...record, _id: new mongoose.Types.ObjectId() })));
  async function single(drawer = true) { const res = response(); const req = { user: { id: actor, role: "Team Leader" }, params: { id: String(id) }, body: { assignedSalesPerson: String(target) }, headers: {} }; await (drawer ? controller.updateLeadFromDrawer(req, res) : controller.updateLead(req, res)); return res; }
  async function bulk() { const res = response(); await controller.bulkAssignLeads({ user: { id: actor, role: "Team Leader" }, leadVisibility: { all: true }, body: { leadIds: [String(id)], assigneeId: String(target) } }, res); return res; }
  for (const drawer of [true, false]) {
    oldAssignee = null; access.permissions = {}; assert.equal((await single(drawer)).code, 403);
    access.permissions = { "leads:assign": true }; assert.equal((await single(drawer)).code, 200);
    oldAssignee = previousAssignee; assert.equal((await single(drawer)).code, 403);
    access.permissions = { "leads:reassign": true }; assert.equal((await single(drawer)).code, 200);
  }
  access.permissions = { "leads:assign": true }; oldAssignee = null; assert.equal((await bulk()).code, 403);
  access.permissions = { "leads:bulkAssign": true }; assert.equal((await bulk()).code, 403);
  access.permissions = { "leads:bulkAssign": true, "leads:assign": true }; assert.equal((await bulk()).code, 200);
  oldAssignee = previousAssignee; assert.equal((await bulk()).code, 403);
  access.permissions["leads:reassign"] = true; assert.equal((await bulk()).code, 200);
  scopeAllowed = false; assert.equal((await single()).code, 404); assert.equal((await bulk()).code, 404);
  assert.equal(writes, 6);
});
