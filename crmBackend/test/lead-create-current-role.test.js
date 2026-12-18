const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../src/models/User");
const Role = require("../src/models/Role");

test("lead creation and permission endpoint follow active database role", async (t) => {
  const previous = process.env.JWT_SECRET; process.env.JWT_SECRET = "lead-create-current-role-test";
  t.after(() => { if (previous === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previous; });
  const id = new mongoose.Types.ObjectId(); let role = "Team Leader", active = true, roleActive = true, allowed = false;
  t.mock.method(User, "findOne", () => ({ select() { return this; }, session() { return this; }, lean: async () => active ? { _id: id, role } : null }));
  t.mock.method(Role, "findOne", () => ({ select() { return this; }, session() { return this; }, lean: async () => roleActive ? { permissions: { "leads:create": allowed } } : null }));
  t.mock.method(require("../src/services/legacyLeadWorkspace"), "ensureLegacyWorkspaces", (req, res, next) => next());
  const path = require.resolve("../src/routes/leadRoutes"); delete require.cache[path]; t.after(() => delete require.cache[path]);
  const app = express(); app.use(express.json()); app.use("/leads", require(path));
  const server = await new Promise(resolve => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); }); t.after(() => new Promise(resolve => server.close(resolve)));
  const token = jwt.sign({ id: String(id), role: "Admin" }, process.env.JWT_SECRET);
  const request = (method, suffix = "") => fetch(`http://127.0.0.1:${server.address().port}/leads${suffix}`, { method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, ...(method === "POST" ? { body: "{}" } : {}) });
  const check = async (expected, status) => { assert.deepEqual((await (await request("GET", "/create-permission")).json()).data, { role, create: expected }); assert.equal((await request("POST")).status, status); };
  await check(false, 403);
  allowed = true; await check(true, 400);
  allowed = false; await check(false, 403);
  role = "Admin"; roleActive = false; await check(true, 400);
  role = "Sales Executive"; allowed = true; await check(false, 403);
  active = false; assert.equal((await request("GET", "/create-permission")).status, 403); assert.equal((await request("POST")).status, 403);
});
