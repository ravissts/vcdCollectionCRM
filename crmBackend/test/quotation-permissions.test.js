const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../src/models/User");
const Role = require("../src/models/Role");
const controller = require("../src/controllers/quotationController");

test("quotation write routes enforce independent current role permissions", async (t) => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "quotation-permission-test-secret";
  t.after(() => { if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret; });
  const ids = { admin: new mongoose.Types.ObjectId(), leader: new mongoose.Types.ObjectId(), sales: new mongoose.Types.ObjectId(), inactive: new mongoose.Types.ObjectId(), deleted: new mongoose.Types.ObjectId(), quote: new mongoose.Types.ObjectId() };
  const actors = new Map([[String(ids.admin), { _id: ids.admin, role: "Admin", isActive: true }], [String(ids.leader), { _id: ids.leader, role: "Team Leader", isActive: true }], [String(ids.sales), { _id: ids.sales, role: "Sales Executive", isActive: true }], [String(ids.inactive), { _id: ids.inactive, role: "Admin", isActive: false }]]);
  const roles = { "Team Leader": { isActive: true, permissions: {} }, "Sales Executive": { isActive: true, permissions: {} } };
  t.mock.method(User, "findOne", query => ({ select() { return this; }, session() { return this; }, lean: async () => { const actor = actors.get(String(query._id)); return actor?.isActive === query.isActive ? actor : null; } }));
  t.mock.method(Role, "findOne", query => ({ select() { return this; }, session() { return this; }, lean: async () => { const role = roles[query.name]; return role?.isActive === query.isActive ? role : null; } }));
  t.mock.method(require("../src/services/legacyLeadWorkspace"), "ensureLegacyWorkspaces", (req, res, next) => next());
  t.mock.method(require("../src/middleware/leadVisibility"), "requireOwnLeadVisibility", (req, res, next) => next());
  let teamOnly = false;
  t.mock.method(require("../src/services/leadVisibility"), "loadLeadVisibility", async id => ({ actor: actors.get(String(id)), all: false, team: true, assigneeIds: teamOnly ? [] : [id] }));
  const realApprove = controller.approveQuotation;
  const realReject = controller.rejectQuotation;
  for (const name of ["createQuotation", "updateQuotation", "approveQuotation", "rejectQuotation"]) t.mock.method(controller, name, (req, res) => res.status(200).json({ role: req.user.role }));
  const routerPath = require.resolve("../src/routes/quotationRoutes"); delete require.cache[routerPath];
  t.after(() => delete require.cache[routerPath]);
  const app = express(); app.use(express.json()); app.use("/quotations", require(routerPath));
  const server = await new Promise(resolve => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/quotations`;
  const token = (id, role = "Admin") => jwt.sign({ id: String(id), role, permissions: { "quotations:addEstimates": true, "quotations:reviewEstimates": true } }, process.env.JWT_SECRET);
  const request = (method, path, id) => fetch(url + path, { method, headers: { ...(id ? { authorization: `Bearer ${token(id)}` } : {}), "content-type": "application/json" }, ...(method === "GET" ? {} : { body: "{}" }) });
  const add = [["POST", ""], ["PUT", `/${ids.quote}`]];
  const review = [["PATCH", `/${ids.quote}/approve`], ["PATCH", `/${ids.quote}/reject`], ["PATCH", `/${ids.quote}/APPROVE`]];
  for (const [method, path] of [...add, ...review]) {
    assert.equal((await request(method, path)).status, 401);
    for (const id of [ids.leader, ids.sales, ids.inactive, ids.deleted]) assert.equal((await request(method, path, id)).status, 403);
    assert.equal((await request(method, path, ids.admin)).status, 200);
  }
  for (const [id, role] of [[ids.leader, "Team Leader"], [ids.sales, "Sales Executive"]]) {
    roles[role].permissions = { "quotations:addEstimates": true };
    for (const [method, path] of add) assert.equal((await request(method, path, id)).status, 200);
    for (const [method, path] of review) assert.equal((await request(method, path, id)).status, 403);
    roles[role].permissions = { "quotations:reviewEstimates": true };
    for (const [method, path] of add) assert.equal((await request(method, path, id)).status, 403);
    for (const [method, path] of review) assert.equal((await request(method, path, id)).status, 200);
    roles[role].isActive = false;
    assert.equal((await request("PATCH", `/${ids.quote}/approve`, id)).status, 403);
    roles[role].isActive = true;
  }
  const result = await (await request("GET", "/management-permissions", ids.sales)).json();
  assert.deepEqual(result.data, { role: "Sales Executive", addEstimates: false, reviewEstimates: true });
  teamOnly = true;
  roles["Team Leader"].permissions = { "quotations:reviewEstimates": true };
  assert.equal((await request("PATCH", `/${ids.quote}/approve`, ids.leader)).status, 200);
  assert.equal((await request("PATCH", `/${ids.quote}/reject`, ids.leader)).status, 200);
  roles["Team Leader"].permissions = {};
  assert.equal((await request("PATCH", `/${ids.quote}/approve`, ids.leader)).status, 403);
  for (const fn of [realApprove, realReject]) {
    let status;
    await fn({ user: { role: "Sales Executive" } }, { status(code) { status = code; return this; }, json() {} });
    assert.equal(status, 403, "existing review role restriction remains enforced");
  }
});
