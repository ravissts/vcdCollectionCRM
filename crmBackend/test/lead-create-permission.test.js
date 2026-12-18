const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Role = require("../src/models/Role");
const User = require("../src/models/User");
const Lead = require("../src/models/Lead");
const LeadActivity = require("../src/models/LeadActivity");
const events = require("../src/services/notificationEvents");
const { createLead } = require("../src/controllers/leadController");
const response = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });

test("create permission grants and revokes lead creation for each role", async (t) => {
  let permission = false; let allowAssign = false; let roleActive = true; let writes = 0;
  t.mock.method(Role, "findOne", (query) => ({ select() { return this; }, session() { return this; }, lean: async () => roleActive && query.isActive ? { permissions: { "leads:create": permission, "leads:assign": allowAssign } } : null }));
  t.mock.method(User, "findOne", query => ({ select() { return this; }, session() { return this; }, lean: async () => ({ _id: query._id, role: "Team Leader" }) }));
  t.mock.method(events, "ensureNotificationIndexes", async () => {});
  t.mock.method(events, "notifyAdminsInTransaction", async () => {});
  t.mock.method(events, "notifySalesExecutiveInTransaction", async () => {});
  t.mock.method(Lead.db, "transaction", async fn => fn({}));
  t.mock.method(Lead, "exists", () => ({ session: async () => false }));
  t.mock.method(Lead, "findOne", () => ({ select() { return this; }, sort() { return this; }, collation() { return this; }, session() { return this; }, lean: async () => null }));
  t.mock.method(Lead, "create", async ([data]) => { writes++; return [new Lead(data)]; });
  t.mock.method(LeadActivity, "create", async () => [{ _id: new mongoose.Types.ObjectId() }]);
  async function request(role, extra = {}) {
    const res = response();
    await createLead({ user: { role, id: new mongoose.Types.ObjectId() }, headers: {}, body: { customerName: "Customer", mobileNumber: "9000000001", ...extra } }, res);
    return res;
  }
  for (const role of ["Team Leader", "Sales Executive"]) {
    permission = false; assert.equal((await request(role)).code, 403);
    permission = true; assert.equal((await request(role)).code, 201);
    permission = false; assert.equal((await request(role)).code, 403);
  }
  permission = false; roleActive = false; assert.equal((await request("Admin")).code, 201);
  roleActive = true; permission = true; const assignee = String(new mongoose.Types.ObjectId());
  assert.equal((await request("Team Leader", { assignedSalesPerson: assignee })).code, 403);
  allowAssign = true; assert.equal((await request("Team Leader", { assignedSalesPerson: assignee })).code, 201);
  assert.equal(writes, 4);
});
