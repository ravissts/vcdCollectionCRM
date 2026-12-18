const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../src/models/User");
const Role = require("../src/models/Role");
const Lead = require("../src/models/Lead");
const Quotation = require("../src/models/Quotation");
const Activity = require("../src/models/LeadActivity");
const events = require("../src/services/notificationEvents");
const legacy = require("../src/services/legacyLeadWorkspace");

test("lead APIs enforce current visibility against direct requests and stale JWT roles", async (t) => {
  const previousSecret = process.env.JWT_SECRET; process.env.JWT_SECRET = "visibility-test-secret";
  t.after(() => { if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret; });
  const actorId = new mongoose.Types.ObjectId(); const memberId = new mongoose.Types.ObjectId(); const outsiderId = new mongoose.Types.ObjectId();
  const ownId = new mongoose.Types.ObjectId(); const teamId = new mongoose.Types.ObjectId(); const otherId = new mongoose.Types.ObjectId();
  let active = true; let actorRole = "Team Leader"; let permissions = {};
  const data = [{ _id: ownId, customerName: "Own", assignedSalesPerson: actorId, leadStatus: "Pending", requirements: {}, remarks: "" }, { _id: teamId, customerName: "Team", assignedSalesPerson: memberId }, { _id: otherId, customerName: "Other", assignedSalesPerson: outsiderId }];
  const match = (doc, filter) => {
    if (filter._id && String(filter._id) !== String(doc._id)) return false;
    if (filter.assignedSalesPerson && String(filter.assignedSalesPerson) !== String(doc.assignedSalesPerson)) return false;
    const list = filter.$expr?.$in?.[1];
    return !list || list.some(id => String(id) === String(doc.assignedSalesPerson));
  };
  t.mock.method(User, "findOne", () => ({ select() { return this; }, session() { return this; }, lean: async () => active ? { _id: actorId, role: actorRole } : null }));
  t.mock.method(User, "find", () => ({ select() { return this; }, lean: async () => [{ _id: memberId, name: "Member" }] }));
  t.mock.method(Role, "findOne", () => ({ select() { return this; }, session() { return this; }, lean: async () => ({ permissions }) }));
  t.mock.method(legacy, "ensureLegacyWorkspaces", (_req, _res, next) => next());
  t.mock.method(Lead, "find", filter => ({ populate() { return this; }, select() { return this; }, sort: async () => data.filter(doc => match(doc, filter)), lean: async () => data.filter(doc => match(doc, filter)) }));
  t.mock.method(Lead, "findOne", filter => ({ populate: async () => data.find(doc => match(doc, filter)) || null, select: async () => data.find(doc => match(doc, filter)) || null, session: async () => data.find(doc => match(doc, filter)) || null }));
  t.mock.method(events, "ensureNotificationIndexes", async () => {});
  t.mock.method(events, "notifyAdminsInTransaction", async () => {});
  t.mock.method(Lead.db, "transaction", async fn => fn({}));
  t.mock.method(Lead, "findOneAndUpdate", async (filter, update) => { const doc = data.find(item => match(item, filter)); return doc ? { ...doc, ...update.$set, populate: async function () { return this; } } : null; });
  t.mock.method(Quotation, "exists", () => ({ session: async () => null }));
  t.mock.method(Lead, "deleteOne", async () => ({ deletedCount: 1 }));
  t.mock.method(Activity, "create", async ([item]) => [{ ...item, _id: new mongoose.Types.ObjectId() }]);
  t.mock.method(Lead, "exists", async filter => Boolean(data.find(doc => match(doc, filter))));
  t.mock.method(Lead, "findOneAndDelete", async filter => data.find(doc => match(doc, filter)) || null);
  t.mock.method(Activity, "find", () => ({ populate() { return this; }, sort: async () => [] }));
  const path = require.resolve("../src/routes/leadRoutes"); delete require.cache[path]; t.after(() => { delete require.cache[path]; });
  const app = express(); app.use(express.json()); app.use("/api/leads", require(path));
  const server = await new Promise(resolve => { const instance = app.listen(0, "127.0.0.1", () => resolve(instance)); });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/leads`;
  const token = jwt.sign({ id: String(actorId), role: "Admin" }, process.env.JWT_SECRET);
  const request = (path, options = {}) => fetch(base + path, { ...options, headers: { authorization: `Bearer ${token}`, ...(options.body ? { "content-type": "application/json" } : {}) } });
  async function listNames() { const res = await request(""); assert.equal(res.status, 200); return (await res.json()).data.map(x => x.customerName).sort(); }
  assert.deepEqual(await listNames(), []);
  assert.equal((await request(`/${ownId}`)).status, 404);
  assert.equal((await request("/team")).status, 403);
  permissions = { "leads:viewAssigned": true };
  assert.deepEqual(await listNames(), ["Own"]);
  assert.equal((await request(`/${ownId}`)).status, 200);
  assert.equal((await request(`/${ownId}/activities`)).status, 403);
  assert.equal((await request(`/${ownId}`, { method: "DELETE" })).status, 403);
  const updates = [
    ["leads:update", { expectedStartDate: "2028-01-01" }, `/${ownId}/drawer`],
    ["leads:updateStatus", { leadStatus: "Won" }, `/${ownId}/drawer`],
    ["leads:addNotes", { remarks: "Note" }, `/${ownId}/drawer`],
    ["leads:updateRequirements", { requirements: { customerRequirements: "Kitchen" } }, `/${ownId}`],
  ];
  for (const [key, body, path] of updates) {
    assert.equal((await request(path, { method: "PUT", body: JSON.stringify(body) })).status, 403, key);
    permissions[key] = true;
    assert.equal((await request(path, { method: "PUT", body: JSON.stringify(body) })).status, 200, key);
    delete permissions[key];
  }
  permissions["leads:viewActivity"] = true;
  assert.equal((await request(`/${ownId}/activities`)).status, 200);
  permissions["leads:delete"] = true;
  assert.equal((await request(`/${ownId}`, { method: "DELETE" })).status, 200);
  assert.equal((await request(`/${teamId}`)).status, 404);
  assert.equal((await request(`/${teamId}/activities`)).status, 404);
  assert.equal((await request(`/${teamId}`, { method: "PUT", body: JSON.stringify({ remarks: "not written" }) })).status, 404);
  permissions = { "leads:viewTeam": true };
  assert.deepEqual(await listNames(), ["Team"]);
  assert.equal((await request(`/${ownId}`)).status, 404);
  assert.equal((await request(`/${teamId}`)).status, 200);
  assert.equal((await request("/team")).status, 403);
  permissions["salesTeam:monitorPerformance"] = true;
  assert.equal((await request("/team")).status, 200);
  permissions = { "leads:viewAll": true };
  assert.deepEqual(await listNames(), ["Other", "Own", "Team"]);
  assert.equal((await request(`/${otherId}`)).status, 200);
  permissions["leads:delete"] = true;
  assert.equal((await request(`/${otherId}`, { method: "DELETE" })).status, 404);
  permissions = {}; assert.equal((await request(`/${otherId}`)).status, 404);
  actorRole = "Admin"; assert.deepEqual(await listNames(), ["Other", "Own", "Team"]);
  active = false; assert.equal((await request("")).status, 403);
});
