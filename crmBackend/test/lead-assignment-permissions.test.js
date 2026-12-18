const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const User = require("../src/models/User");
const Role = require("../src/models/Role");
const { loadAssignmentAccess, assignmentPermission, assignmentChangePermission, assignmentScope } = require("../src/services/leadAssignmentPermissions");

test("assignment access reads the active actor and their current role permissions", async (t) => {
  let actor = { _id: new mongoose.Types.ObjectId(), role: "Team Leader" };
  let role = { permissions: { "leads:assign": true, "leads:reassign": false, "leads:bulkAssign": true } };
  t.mock.method(User, "findOne", query => ({ select() { return this; }, session() { return this; }, lean: async () => query.isActive ? actor : null }));
  t.mock.method(Role, "findOne", query => ({ select() { return this; }, session() { return this; }, lean: async () => query.name === actor.role && query.isActive ? role : null }));
  const access = await loadAssignmentAccess(actor._id);
  assert.equal(assignmentPermission(access, "leads:assign"), true);
  assert.equal(assignmentPermission(access, "leads:reassign"), false);
  assert.equal(assignmentPermission(access, "leads:bulkAssign"), true);
  role = { permissions: { "leads:reassign": true } };
  const changed = await loadAssignmentAccess(actor._id);
  assert.equal(assignmentPermission(changed, "leads:assign"), false);
  assert.equal(assignmentPermission(changed, "leads:reassign"), true);
  assert.equal(assignmentPermission(changed, "leads:bulkAssign"), false);
  actor = { ...actor, role: "Admin" };
  const admin = await loadAssignmentAccess(actor._id);
  for (const key of ["leads:assign", "leads:reassign", "leads:bulkAssign"]) assert.equal(assignmentPermission(admin, key), true);
  actor = null; assert.equal(await loadAssignmentAccess(new mongoose.Types.ObjectId()), null);
  assert.equal(assignmentChangePermission(null, "user"), "leads:assign");
  assert.equal(assignmentChangePermission("old", "new"), "leads:reassign");
  assert.equal(assignmentChangePermission("old", null), "leads:reassign");
  assert.equal(assignmentChangePermission("same", "same"), null);
});


test("assignment scope limits leaders to themselves and their team and other roles to their own leads", async (t) => {
  const leader = new mongoose.Types.ObjectId(); const member = new mongoose.Types.ObjectId();
  t.mock.method(User, "find", query => ({ select() { return this; }, session() { return this; }, lean: async () => { assert.equal(String(query.teamLeader), String(leader)); return [{ _id: member }]; } }));
  const team = await assignmentScope({ id: leader, role: "Team Leader", admin: false });
  assert.deepEqual(team.assignedSalesPerson.$in.map(String), [String(leader), String(member)]);
  assert.equal(String((await assignmentScope({ id: member, role: "Sales Executive", admin: false })).assignedSalesPerson), String(member));
  assert.deepEqual(await assignmentScope({ admin: true }), {});
});
