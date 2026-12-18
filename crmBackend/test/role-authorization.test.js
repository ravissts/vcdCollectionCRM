const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../src/models/User");
const controller = require("../src/controllers/roleController");

test("role writes reload the active Admin and never trust the token role", async (t) => {
  const old = process.env.JWT_SECRET; process.env.JWT_SECRET = "role-authorization-isolated-test";
  t.after(() => { if (old === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = old; });
  const ids = { admin: new mongoose.Types.ObjectId(), leader: new mongoose.Types.ObjectId(), sales: new mongoose.Types.ObjectId(), inactive: new mongoose.Types.ObjectId(), deleted: new mongoose.Types.ObjectId(), role: new mongoose.Types.ObjectId() };
  const actors = new Map([[String(ids.admin), { _id: ids.admin, role: "Admin", isActive: true }], [String(ids.leader), { _id: ids.leader, role: "Team Leader", isActive: true }], [String(ids.sales), { _id: ids.sales, role: "Sales Executive", isActive: true }], [String(ids.inactive), { _id: ids.inactive, role: "Admin", isActive: false }]]);
  let dbError = false, calls = [];
  t.mock.method(User, "findOne", filter => ({ select() { return this; }, lean: async () => { if (dbError) throw new Error("database unavailable"); const actor = actors.get(String(filter._id)); return actor?.isActive === filter.isActive ? actor : null; } }));
  for (const name of ["createRole", "updateRole", "updateRoleStatus"]) t.mock.method(controller, name, (req, res) => { calls.push({ name, role: req.user.role }); res.status(204).end(); });
  const path = require.resolve("../src/routes/roleRoutes"); delete require.cache[path]; t.after(() => delete require.cache[path]);
  const app = express(); app.use(express.json()); app.use("/roles", require(path));
  const server = await new Promise(resolve => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); }); t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/roles`;
  const token = (id, role = "Admin") => jwt.sign({ id: String(id), role }, process.env.JWT_SECRET);
  const request = (method, suffix, body, bearer) => fetch(base + suffix, { method, headers: { ...(bearer ? { authorization: `Bearer ${bearer}` } : {}), "content-type": "application/json" }, body: JSON.stringify(body) });
  const endpoints = [["POST", "", { name: "Test" }], ["PUT", `/${ids.role}`, { name: "Edited" }], ["PUT", `/${ids.role}`, { permissions: { "leads:create": true } }], ["PATCH", `/${ids.role}/status`, { isActive: false }]];
  for (const [method, suffix, body] of endpoints) {
    assert.equal((await request(method, suffix, body)).status, 401);
    assert.equal((await request(method, suffix, body, "invalid")).status, 401);
    for (const id of [ids.leader, ids.sales, ids.inactive, ids.deleted, "not-an-id"]) assert.equal((await request(method, suffix, body, token(id))).status, 403);
    assert.equal((await request(method, suffix, body, token(ids.admin, "Sales Executive"))).status, 204);
    dbError = true; assert.equal((await request(method, suffix, body, token(ids.admin))).status, 500); dbError = false;
  }
  assert.deepEqual(calls.map(call => call.name), ["createRole", "updateRole", "updateRole", "updateRoleStatus"]);
  assert.ok(calls.every(call => call.role === "Admin"));
  actors.get(String(ids.admin)).role = "Sales Executive";
  for (const [method, suffix, body] of endpoints) assert.equal((await request(method, suffix, body, token(ids.admin))).status, 403);
});

test("authorized role writes retain existing request validation", async (t) => {
  const old = process.env.JWT_SECRET; process.env.JWT_SECRET = "role-validation-isolated-test";
  t.after(() => { if (old === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = old; });
  const actor = new mongoose.Types.ObjectId(), role = new mongoose.Types.ObjectId();
  t.mock.method(User, "findOne", () => ({ select() { return this; }, lean: async () => ({ _id: actor, role: "Admin" }) }));
  const path = require.resolve("../src/routes/roleRoutes"); delete require.cache[path]; t.after(() => delete require.cache[path]);
  const app = express(); app.use(express.json()); app.use("/roles", require(path));
  const server = await new Promise(resolve => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); }); t.after(() => new Promise(resolve => server.close(resolve)));
  const token = jwt.sign({ id: String(actor), role: "Sales Executive" }, process.env.JWT_SECRET);
  for (const [method, suffix, body] of [["POST", "", { name: "" }], ["PUT", `/${role}`, { permissions: { "leads:create": "true" } }], ["PATCH", `/${role}/status`, { isActive: "false" }]]) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/roles${suffix}`, { method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body) });
    assert.equal(response.status, 400);
  }
});
