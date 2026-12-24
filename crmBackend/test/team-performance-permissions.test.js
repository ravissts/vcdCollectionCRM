const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../src/models/User");
const Role = require("../src/models/Role");

test("team performance routes require current active permission and team visibility", async (t) => {
  const old = process.env.JWT_SECRET; process.env.JWT_SECRET = "team-performance-test-secret";
  t.after(() => { if (old === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = old; });
  const actorId = new mongoose.Types.ObjectId(), member = new mongoose.Types.ObjectId();
  let active = true, role = "Team Leader", roleActive = true, permissions = {};
  t.mock.method(User, "findOne", () => ({ select() { return this; }, session() { return this; }, lean: async () => active ? { _id: actorId, role } : null }));
  t.mock.method(User, "find", () => ({ select() { return this; }, lean: async () => [] }));
  t.mock.method(Role, "findOne", () => ({ select() { return this; }, session() { return this; }, lean: async () => roleActive ? { permissions } : null }));
  t.mock.method(require("../src/services/legacyLeadWorkspace"), "ensureLegacyWorkspaces", (req, res, next) => next());
  const controller = require("../src/controllers/leadController");
  for (const name of ["getTeamLeads", "getTeamMember"]) t.mock.method(controller, name, (req, res) => res.json({ role: req.user.role }));
  const routePath = require.resolve("../src/routes/leadRoutes"); delete require.cache[routePath]; t.after(() => delete require.cache[routePath]);
  const app = express(); app.use("/leads", require(routePath));
  const server = await new Promise(resolve => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); }); t.after(() => new Promise(resolve => server.close(resolve)));
  const token = jwt.sign({ id: String(actorId), role: "Admin", permissions: { "salesTeam:monitorPerformance": true } }, process.env.JWT_SECRET);
  const request = path => fetch(`http://127.0.0.1:${server.address().port}/leads${path}`, { headers: { authorization: `Bearer ${token}` } });
  for (const path of ["/team", `/team/${member}`]) {
    permissions = { "leads:viewTeam": true }; assert.equal((await request(path)).status, 403);
    permissions = { "salesTeam:monitorPerformance": true }; assert.equal((await request(path)).status, 403);
    permissions = { "salesTeam:monitorPerformance": true, "leads:viewTeam": true }; assert.equal((await request(path)).status, 200);
    delete permissions["salesTeam:monitorPerformance"]; assert.equal((await request(path)).status, 403);
    roleActive = false; permissions["salesTeam:monitorPerformance"] = true; assert.equal((await request(path)).status, 403); roleActive = true;
    active = false; assert.equal((await request(path)).status, 403); active = true;
    role = "Admin"; permissions = {}; assert.equal((await request(path)).status, 200); role = "Team Leader";
  }
  permissions = { "salesTeam:monitorPerformance": true };
  assert.deepEqual((await (await request("/team-performance-permission")).json()).data, { role: "Team Leader", monitorPerformance: true });
});
