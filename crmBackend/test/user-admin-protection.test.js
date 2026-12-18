const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../src/models/User");
const Role = require("../src/models/Role");

test("only active Admins may edit or change status of existing Admin accounts", async (t) => {
  const old = process.env.JWT_SECRET; process.env.JWT_SECRET = "admin-account-protection-test";
  t.after(() => { if (old === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = old; });
  const ids = { admin: new mongoose.Types.ObjectId(), manager: new mongoose.Types.ObjectId(), sales: new mongoose.Types.ObjectId(), otherAdmin: new mongoose.Types.ObjectId() };
  const docs = new Map([[String(ids.admin), { _id: ids.admin, role: "Admin", isActive: true }], [String(ids.manager), { _id: ids.manager, role: "Team Leader", isActive: true }], [String(ids.sales), { _id: ids.sales, role: "Sales Executive", isActive: true }], [String(ids.otherAdmin), { _id: ids.otherAdmin, role: "Admin", isActive: true }]]);
  let granted = true, writes = 0;
  t.mock.method(User, "findOne", query => ({ select() { return this; }, lean: async () => { const doc = docs.get(String(query._id)); return doc && doc.isActive === query.isActive ? doc : null; } }));
  t.mock.method(Role, "findOne", () => ({ select() { return this; }, lean: async () => ({ permissions: { "users:manage": granted } }) }));
  t.mock.method(User.db, "transaction", async fn => fn({}));
  t.mock.method(User, "findById", id => ({ session: async () => { const doc = docs.get(String(id)); return doc && { ...doc, async save() { writes++; Object.assign(doc, this); } }; }, select: async () => docs.get(String(id)) }));
  t.mock.method(User, "findOneAndUpdate", (query, update) => ({ select: async () => { const doc = docs.get(String(query._id)); if (!doc || doc.role === "Admin") return null; writes++; Object.assign(doc, update); return doc; } }));
  t.mock.method(User, "findByIdAndUpdate", (id, update) => ({ select: async () => { const doc = docs.get(String(id)); if (!doc) return null; writes++; Object.assign(doc, update); return doc; } }));
  t.mock.method(User, "exists", async query => { const doc = docs.get(String(query._id)); return doc?.role === query.role ? { _id: doc._id } : null; });
  const path = require.resolve("../src/routes/userRoutes"); delete require.cache[path]; t.after(() => delete require.cache[path]);
  const app = express(); app.use(express.json()); app.use("/users", require(path));
  const server = await new Promise(resolve => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); }); t.after(() => new Promise(resolve => server.close(resolve)));
  const token = (id, role) => jwt.sign({ id: String(id), role }, process.env.JWT_SECRET);
  const request = (method, target, body, id, claimedRole) => fetch(`http://127.0.0.1:${server.address().port}/users/${target}${method === "PATCH" ? "/status" : ""}`, { method, headers: { authorization: `Bearer ${token(id, claimedRole)}`, "content-type": "application/json" }, body: JSON.stringify(body) });
  for (const [method, body] of [["PUT", { name: "Changed" }], ["PUT", { password: "new-password" }], ["PUT", { isActive: false }], ["PATCH", { isActive: false }]]) {
    assert.equal((await request(method, ids.otherAdmin, body, ids.manager, "Admin")).status, 403);
  }
  assert.equal(writes, 0);
  assert.equal((await request("PUT", ids.sales, { name: "Updated" }, ids.manager, "Admin")).status, 200);
  assert.equal((await request("PATCH", ids.sales, { isActive: false }, ids.manager, "Admin")).status, 200);
  granted = false; assert.equal((await request("PUT", ids.sales, { name: "Denied" }, ids.manager, "Admin")).status, 403);
  assert.equal((await request("PUT", ids.otherAdmin, { name: "Admin updated" }, ids.admin, "Sales Executive")).status, 200);
  assert.equal((await request("PATCH", ids.otherAdmin, { isActive: false }, ids.admin, "Sales Executive")).status, 200);
  assert.equal(writes, 4);
});
