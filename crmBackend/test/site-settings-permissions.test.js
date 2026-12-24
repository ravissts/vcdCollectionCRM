const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../src/models/User");
const Role = require("../src/models/Role");
const Lead = require("../src/models/Lead");
const FollowUp = require("../src/models/FollowUp");
const followUp = require("../src/controllers/followUpController");

test("measurement configuration writes require current settings:manage", async (t) => {
  const oldSecret = process.env.JWT_SECRET; process.env.JWT_SECRET = "settings-permission-test-secret";
  t.after(() => { if (oldSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = oldSecret; });
  const id = new mongoose.Types.ObjectId(); let role = "Team Leader", active = true, permissions = {}, roleActive = true;
  const actor = () => active ? { _id: id, role, isActive: true } : null;
  t.mock.method(User, "findById", () => ({ select() { return this; }, lean: async () => actor() }));
  t.mock.method(User, "findOne", () => ({ select() { return this; }, session() { return this; }, lean: async () => actor() }));
  t.mock.method(Role, "findOne", () => ({ select() { return this; }, session() { return this; }, lean: async () => roleActive ? { permissions } : null }));
  const controller = require("../src/controllers/materialCategoryController");
  for (const name of ["saveMeasurementConfiguration", "backfillMeasurementConfigurations"]) t.mock.method(controller, name, (req, res) => res.json({ role: req.user.role, allowed: req.settingsManage }));
  const routePath = require.resolve("../src/routes/materialCategoryRoutes"); delete require.cache[routePath]; t.after(() => delete require.cache[routePath]);
  const app = express(); app.use(express.json()); app.use("/material-categories", require(routePath));
  const server = await new Promise(resolve => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); }); t.after(() => new Promise(resolve => server.close(resolve)));
  const token = jwt.sign({ id: String(id), role: "Admin", permissions: { "settings:manage": true } }, process.env.JWT_SECRET);
  const request = path => fetch(`http://127.0.0.1:${server.address().port}/material-categories${path}`, { method: "POST", headers: { authorization: `Bearer ${token}` } });
  for (const path of ["/measurement-configurations/backfill", `/subcategories/${id}/measurement-config`]) {
    permissions = {}; assert.equal((await request(path)).status, 403);
    permissions = { "siteVisits:schedule": true }; assert.equal((await request(path)).status, 403);
    permissions = { "settings:manage": true }; assert.equal((await request(path)).status, 200);
    roleActive = false; assert.equal((await request(path)).status, 403); roleActive = true;
    active = false; assert.equal((await request(path)).status, 403); active = true;
    role = "Admin"; permissions = {}; assert.equal((await request(path)).status, 200); role = "Team Leader";
  }
});

test("site visit scheduling and rescheduling require schedule access while regular follow-ups remain independent", async (t) => {
  const actor = new mongoose.Types.ObjectId(), id = new mongoose.Types.ObjectId();
  const response = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });
  let res = response();
  await followUp.createFollowUp({ user: { id: actor, role: "Sales Executive" }, body: { followUpType: "Site Visit" }, followUpPermissions: {} }, res); assert.equal(res.code, 403);
  res = response(); await followUp.createFollowUp({ user: { id: actor, role: "Sales Executive" }, body: { followUpType: "Call" }, followUpPermissions: {} }, res); assert.equal(res.code, 400);
  res = response(); await followUp.createFollowUp({ user: { id: actor, role: "Sales Executive" }, body: { followUpType: "Site Visit" }, followUpPermissions: { scheduleSiteVisit: true } }, res); assert.equal(res.code, 400);
  t.mock.method(mongoose, "startSession", async () => ({ withTransaction: async fn => fn(), endSession: async () => {} }));
  const current = { leadId: id, followUpType: "Site Visit", followUpTime: "10:00", status: "Pending" };
  t.mock.method(FollowUp, "findOne", () => ({ session: async () => current }));
  t.mock.method(Lead, "findOneAndUpdate", () => ({ select() { return this; }, session: async () => null }));
  const call = async (body, permission) => { const result = response(); await followUp.updateFollowUp({ user: { id: actor, role: "Sales Executive" }, params: { id: String(id) }, body, followUpPermissions: { scheduleSiteVisit: permission } }, result); return result.code; };
  assert.equal(await call({ followUpTime: "11:00" }, false), 403);
  assert.equal(await call({ status: "Rescheduled" }, false), 403);
  assert.equal(await call({ followUpTime: "11:00" }, true), 403); // existing assigned-lead check still applies
  assert.equal(await call({ discussionNotes: "Updated" }, false), 403); // reaches the same ownership check
});
