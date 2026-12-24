const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../src/models/User");
const Role = require("../src/models/Role");
const controller = require("../src/controllers/userController");

test("user write routes enforce current users:manage permission and block self-deactivation", async (t) => {
  const originalSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "isolated-user-authorization-test-secret";
  t.after(() => { if (originalSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = originalSecret; });
  const ids = { admin: new mongoose.Types.ObjectId(), leader: new mongoose.Types.ObjectId(), executive: new mongoose.Types.ObjectId(), inactive: new mongoose.Types.ObjectId(), deleted: new mongoose.Types.ObjectId(), target: new mongoose.Types.ObjectId() };
  const actors = new Map([[String(ids.admin), { _id: ids.admin, role: "Admin", isActive: true }], [String(ids.leader), { _id: ids.leader, role: "Team Leader", isActive: true }], [String(ids.executive), { _id: ids.executive, role: "Sales Executive", isActive: true }], [String(ids.inactive), { _id: ids.inactive, role: "Admin", isActive: false }]]);
  t.mock.method(User, "findOne", query => ({ select() { return this; }, lean: async () => { const actor = actors.get(String(query._id)); return actor && actor.isActive === query.isActive ? actor : null; } }));
  const roles = new Map([["Team Leader", { isActive: true, permissions: {} }], ["Sales Executive", { isActive: true, permissions: {} }]]);
  t.mock.method(Role, "findOne", query => ({ select() { return this; }, lean: async () => { const role = roles.get(query.name); return role?.isActive === query.isActive ? role : null; } }));
  let calls = [];
  for (const name of ["createUser", "updateUser", "deleteUser", "updateUserStatus"]) t.mock.method(controller, name, (req, res) => { calls.push({ name, role: req.user.role }); res.status(204).end(); });
  const routerPath = require.resolve("../src/routes/userRoutes");
  delete require.cache[routerPath];
  t.after(() => { delete require.cache[routerPath]; });
  const app = express(); app.use(express.json()); app.use("/api/users", require(routerPath));
  const server = await new Promise(resolve => { const instance = app.listen(0, "127.0.0.1", () => resolve(instance)); });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/users`;
  const token = (id, role = "Admin") => jwt.sign({ id: String(id), role }, process.env.JWT_SECRET);
  const endpoints = [["POST", "", {}], ["PUT", `/${ids.target}`, { name: "Test" }], ["DELETE", `/${ids.target}`, undefined], ["PATCH", `/${ids.target}/status`, { isActive: false }]];
  async function request(method, path, body, jwtToken) {
    return fetch(base + path, { method, headers: { ...(jwtToken ? { authorization: `Bearer ${jwtToken}` } : {}), ...(body !== undefined ? { "content-type": "application/json" } : {}) }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
  }
  for (const [method, path, body] of endpoints) {
    assert.equal((await request(method, path, body)).status, 401);
    assert.equal((await request(method, path, body, "invalid")).status, 401);
    for (const id of [ids.leader, ids.executive, ids.inactive, ids.deleted]) assert.equal((await request(method, path, body, token(id))).status, 403);
    assert.equal((await request(method, path, body, token(ids.admin, "Sales Executive"))).status, 204);
    for (const [id, role] of [[ids.leader, "Team Leader"], [ids.executive, "Sales Executive"]]) {
      roles.get(role).permissions["users:manage"] = true;
      assert.equal((await request(method, path, body, token(id, "Admin"))).status, 204);
      roles.get(role).isActive = false;
      assert.equal((await request(method, path, body, token(id, "Admin"))).status, 403);
      roles.get(role).isActive = true;
      roles.get(role).permissions["users:manage"] = false;
      assert.equal((await request(method, path, body, token(id, "Admin"))).status, 403);
    }
  }
  assert.deepEqual(calls.map(x => x.name), ["createUser", "createUser", "createUser", "updateUser", "updateUser", "updateUser", "deleteUser", "deleteUser", "deleteUser", "updateUserStatus", "updateUserStatus", "updateUserStatus"]);
  assert.deepEqual(calls.map(x => x.role), Array(4).fill(["Admin", "Team Leader", "Sales Executive"]).flat());
  let permissions = await (await request("GET", "/management-permissions", undefined, token(ids.leader))).json();
  assert.deepEqual(permissions.data, { role: "Team Leader", manage: false });
  roles.get("Team Leader").permissions["users:manage"] = true;
  permissions = await (await request("GET", "/management-permissions", undefined, token(ids.leader))).json();
  assert.deepEqual(permissions.data, { role: "Team Leader", manage: true });
  assert.equal((await request("GET", "/management-permissions", undefined, token(ids.inactive))).status, 403);
  for (const [method, path] of [["PUT", `/${ids.admin}`], ["PATCH", `/${ids.admin}/status`]]) {
    assert.equal((await request(method, path, { isActive: false }, token(ids.admin))).status, 403);
    assert.equal((await request(method, path, { isActive: true }, token(ids.admin))).status, 204);
  }
  for (const value of ["false", 0, null]) {
    assert.equal((await request("PUT", `/${ids.admin}`, { isActive: value }, token(ids.admin))).status, 403);
  }
  for (const [method, path] of [["PUT", `/${ids.leader}`], ["PATCH", `/${ids.leader}/status`]]) {
    assert.equal((await request(method, path, { isActive: false }, token(ids.leader))).status, 403);
  }
  assert.equal(calls.length, 14);
  for (const [id, role] of [[ids.leader, "Team Leader"], [ids.executive, "Sales Executive"]]) {
    roles.get(role).permissions["users:manage"] = true;
    for (const [method, path] of [["POST", ""], ["PUT", `/${id}`], ["PUT", `/${ids.target}`]]) {
      assert.equal((await request(method, path, { role: "Admin" }, token(id, "Admin"))).status, 403);
      assert.equal((await request(method, path, { role: "Sales Executive" }, token(id, "Admin"))).status, 204);
    }
  }
  for (const [method, path] of [["POST", ""], ["PUT", `/${ids.target}`]]) {
    assert.equal((await request(method, path, { role: "Admin" }, token(ids.admin, "Sales Executive"))).status, 204);
  }
});
