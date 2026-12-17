const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const User = require("../src/models/User");
const Lead = require("../src/models/Lead");
const { getTeamLeads } = require("../src/controllers/leadController");
const { updateUser } = require("../src/controllers/userController");
const response = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });
const query = (value) => ({ select() { return this; }, lean: async () => value, session: async () => value });

test("team endpoint derives membership from authenticated leader and restricts lead query", async (t) => {
  const leader = new mongoose.Types.ObjectId();
  const member = new mongoose.Types.ObjectId();
  t.mock.method(User, "find", (filter) => { assert.equal(filter.role, "Sales Executive"); assert.equal(String(filter.teamLeader), String(leader)); return query([{ _id: member, name: "Member" }]); });
  t.mock.method(Lead, "find", (filter) => { assert.deepEqual(filter.$expr.$in[1], [member]); return query([{ leadStatus: "Won", assignedSalesPerson: member, assignmentWorkspace: new mongoose.Types.ObjectId() }]); });
  const res = response();
  await getTeamLeads({ user: { id: leader, role: "Team Leader" } }, res);
  assert.equal(res.code, 200); assert.equal(res.body.members.length, 1); assert.equal(res.body.data[0].leadStatus, "Won");
  for (const role of ["Admin", "Sales Executive"]) { const denied = response(); await getTeamLeads({ user: { id: leader, role } }, denied); assert.equal(denied.code, 403); }
});

test("non-admin cannot change a team leader reference", async (t) => {
  const id = new mongoose.Types.ObjectId();
  t.mock.method(User, "findById", () => query({ role: "Sales Executive" }));
  t.mock.method(User, "findOne", () => query(null));
  const res = response();
  await updateUser({ user: { id }, params: { id: String(id) }, body: { teamLeader: String(new mongoose.Types.ObjectId()) } }, res);
  assert.equal(res.code, 403);
});

test("team reports do not reveal legacy status before workspace isolation", async (t) => {
  const leader = new mongoose.Types.ObjectId(); const member = new mongoose.Types.ObjectId();
  t.mock.method(User, "find", () => query([{ _id: member, name: "Member" }]));
  t.mock.method(Lead, "find", () => query([{ leadStatus: "Won", assignedSalesPerson: member }]));
  const res = response();
  await getTeamLeads({ user: { id: leader, role: "Team Leader" } }, res);
  assert.equal(res.code, 200); assert.equal(res.body.data[0].leadStatus, "Assigned");
});
