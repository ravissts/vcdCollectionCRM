const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../src/models/User");
const Role = require("../src/models/Role");
const Lead = require("../src/models/Lead");
const controller = require("../src/controllers/followUpController");

test("follow-up endpoints enforce independent current permissions", async (t) => {
  const previous = process.env.JWT_SECRET; process.env.JWT_SECRET = "follow-up-permission-test-secret";
  t.after(() => { if (previous === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previous; });
  const ids = { admin: new mongoose.Types.ObjectId(), leader: new mongoose.Types.ObjectId(), sales: new mongoose.Types.ObjectId(), inactive: new mongoose.Types.ObjectId(), deleted: new mongoose.Types.ObjectId(), item: new mongoose.Types.ObjectId() };
  const actors = new Map([[String(ids.admin), { _id: ids.admin, role: "Admin", isActive: true }], [String(ids.leader), { _id: ids.leader, role: "Team Leader", isActive: true }], [String(ids.sales), { _id: ids.sales, role: "Sales Executive", isActive: true }], [String(ids.inactive), { _id: ids.inactive, role: "Admin", isActive: false }]]);
  const roles = { "Team Leader": { isActive: true, permissions: {} }, "Sales Executive": { isActive: true, permissions: {} } };
  t.mock.method(User, "findOne", query => ({ select() { return this; }, session() { return this; }, lean: async () => { const actor = actors.get(String(query._id)); return actor?.isActive === query.isActive ? actor : null; } }));
  t.mock.method(Role, "findOne", query => ({ select() { return this; }, session() { return this; }, lean: async () => { const role = roles[query.name]; return role?.isActive === query.isActive ? role : null; } }));
  t.mock.method(require("../src/services/legacyLeadWorkspace"), "ensureLegacyWorkspaces", (req, res, next) => next());
  t.mock.method(require("../src/middleware/leadVisibility"), "requireOwnLeadVisibility", (req, res, next) => next());
  for (const name of ["getAllFollowUps", "getSingleFollowUp", "createFollowUp", "updateFollowUp"]) t.mock.method(controller, name, (req, res) => res.status(200).json({ role: req.user.role }));
  const path = require.resolve("../src/routes/followUpRoutes"); delete require.cache[path]; t.after(() => delete require.cache[path]);
  const app = express(); app.use(express.json()); app.use("/follow-ups", require(path));
  const server = await new Promise(resolve => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); }); t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/follow-ups`;
  const token = id => jwt.sign({ id: String(id), role: "Admin", permissions: { "followUps:view": true, "followUps:create": true, "followUps:update": true } }, process.env.JWT_SECRET);
  const request = (method, suffix, id) => fetch(base + suffix, { method, headers: { ...(id ? { authorization: `Bearer ${token(id)}` } : {}), "content-type": "application/json" }, ...(method === "GET" ? {} : { body: "{}" }) });
  const routes = [["view", "GET", ""], ["view", "GET", `/${ids.item}`], ["create", "POST", ""], ["update", "PUT", `/${ids.item}`]];
  for (const [, method, suffix] of routes) {
    assert.equal((await request(method, suffix)).status, 401);
    for (const id of [ids.leader, ids.sales, ids.inactive, ids.deleted]) assert.equal((await request(method, suffix, id)).status, 403);
    assert.equal((await request(method, suffix, ids.admin)).status, 200);
  }
  for (const [id, role] of [[ids.leader, "Team Leader"], [ids.sales, "Sales Executive"]]) {
    for (const key of ["view", "create", "update", "delete"]) {
      roles[role].permissions = { [`followUps:${key}`]: true };
      for (const [expected, method, suffix] of routes) assert.equal((await request(method, suffix, id)).status, key === expected ? 200 : 403);
      assert.equal((await request("DELETE", `/${ids.item}`, id)).status, 404);
    }
    roles[role].isActive = false;
    assert.equal((await request("GET", "", id)).status, 403);
  }
});

test("team lead detail omits follow-up lookup without view permission", async (t) => {
  const { getTeamMemberLead } = require("../src/controllers/leadController");
  const leader = new mongoose.Types.ObjectId(), member = new mongoose.Types.ObjectId(), lead = new mongoose.Types.ObjectId();
  let pipeline;
  t.mock.method(Lead, "aggregate", input => { pipeline = input; return { readConcern: async () => [] }; });
  const response = { status() { return this; }, json() {} };
  for (const view of [false, true]) {
    await getTeamMemberLead({ user: { id: leader, role: "Team Leader" }, params: { id: member, leadId: lead }, managementAccess: {}, followUpPermissions: { view } }, response);
    assert.equal(pipeline.some(stage => stage.$lookup?.from === "followups"), view);
  }
});
