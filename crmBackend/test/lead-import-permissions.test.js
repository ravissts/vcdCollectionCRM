const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../src/models/User");
const Role = require("../src/models/Role");

test("lead import, template and history require current database permission", async (t) => {
  const old = process.env.JWT_SECRET; process.env.JWT_SECRET = "lead-import-permission-test";
  t.after(() => { if (old === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = old; });
  const ids = { admin: new mongoose.Types.ObjectId(), leader: new mongoose.Types.ObjectId(), sales: new mongoose.Types.ObjectId(), inactive: new mongoose.Types.ObjectId(), deleted: new mongoose.Types.ObjectId() };
  const actors = new Map([[String(ids.admin), { _id: ids.admin, role: "Admin", isActive: true }], [String(ids.leader), { _id: ids.leader, role: "Team Leader", isActive: true }], [String(ids.sales), { _id: ids.sales, role: "Sales Executive", isActive: true }], [String(ids.inactive), { _id: ids.inactive, role: "Admin", isActive: false }]]);
  const roles = { "Team Leader": { isActive: true, permissions: {} }, "Sales Executive": { isActive: true, permissions: {} } };
  t.mock.method(User, "findOne", filter => ({ select() { return this; }, session() { return this; }, lean: async () => { const actor = actors.get(String(filter._id)); return actor?.isActive === filter.isActive ? actor : null; } }));
  t.mock.method(Role, "findOne", filter => ({ select() { return this; }, session() { return this; }, lean: async () => { const role = roles[filter.name]; return role?.isActive === filter.isActive ? role : null; } }));
  const upload = require("../src/middleware/uploadMiddleware");
  t.mock.method(upload, "single", () => (req, res, next) => next());
  const controller = require("../src/controllers/leadImportController");
  let calls = 0;
  for (const name of ["importLeads", "downloadTemplate", "getImportHistory"]) t.mock.method(controller, name, (req, res) => { calls++; res.json({ role: req.user.role }); });
  const path = require.resolve("../src/routes/leadImportRoutes"); delete require.cache[path]; t.after(() => delete require.cache[path]);
  const app = express(); app.use("/import", require(path));
  const server = await new Promise(resolve => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); }); t.after(() => new Promise(resolve => server.close(resolve)));
  const token = (id, role = "Admin") => jwt.sign({ id: String(id), role, permissions: { "leads:import": true } }, process.env.JWT_SECRET);
  const request = (method, suffix, bearer) => fetch(`http://127.0.0.1:${server.address().port}/import${suffix}`, { method, headers: bearer ? { authorization: `Bearer ${bearer}` } : {} });
  for (const [method, suffix] of [["POST", "/"], ["GET", "/template"], ["GET", "/history"]]) {
    assert.equal((await request(method, suffix)).status, 401);
    for (const id of [ids.leader, ids.sales, ids.inactive, ids.deleted]) assert.equal((await request(method, suffix, token(id))).status, 403);
    assert.equal((await request(method, suffix, token(ids.admin, "Sales Executive"))).status, 200);
    for (const [id, role] of [[ids.leader, "Team Leader"], [ids.sales, "Sales Executive"]]) {
      roles[role].permissions["leads:import"] = true;
      assert.equal((await request(method, suffix, token(id))).status, 200);
      roles[role].isActive = false; assert.equal((await request(method, suffix, token(id))).status, 403); roles[role].isActive = true;
      roles[role].permissions["leads:import"] = false; assert.equal((await request(method, suffix, token(id))).status, 403);
    }
  }
  assert.equal(calls, 9);
  const permission = await (await request("GET", "/permission", token(ids.leader))).json();
  assert.deepEqual(permission.data, { role: "Team Leader", import: false });
});
