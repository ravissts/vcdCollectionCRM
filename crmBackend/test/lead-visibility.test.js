const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const User = require("../src/models/User");
const Role = require("../src/models/Role");
const { loadLeadVisibility, leadVisibilityFilter } = require("../src/services/leadVisibility");

test("current database permissions select all, team and assigned scopes independently", async (t) => {
  const leaderId = new mongoose.Types.ObjectId(); const memberId = new mongoose.Types.ObjectId(); const teammateId = new mongoose.Types.ObjectId();
  let actor = { _id: leaderId, role: "Team Leader" }; let permissions = {};
  t.mock.method(User, "findOne", query => ({ select() { return this; }, lean: async () => query.isActive ? actor : null }));
  t.mock.method(User, "find", query => ({ select() { return this; }, lean: async () => { assert.equal(String(query.teamLeader), String(leaderId)); return [{ _id: memberId }, { _id: teammateId }]; } }));
  t.mock.method(Role, "findOne", query => ({ select() { return this; }, lean: async () => query.isActive ? { permissions } : null }));
  const ids = (v) => v.assigneeIds.map(String).sort();
  let v = await loadLeadVisibility(leaderId); assert.deepEqual(ids(v), []); assert.equal(v.all, false);
  assert.deepEqual(leadVisibilityFilter(v).$expr.$in[1], []);
  permissions = { "leads:viewAssigned": true }; v = await loadLeadVisibility(leaderId); assert.deepEqual(ids(v), [String(leaderId)]);
  permissions = { "leads:viewTeam": true }; v = await loadLeadVisibility(leaderId); assert.deepEqual(ids(v), [String(memberId), String(teammateId)].sort());
  permissions["leads:viewAssigned"] = true; v = await loadLeadVisibility(leaderId); assert.deepEqual(ids(v), [leaderId, memberId, teammateId].map(String).sort());
  permissions = { "leads:viewAll": true }; v = await loadLeadVisibility(leaderId); assert.equal(v.all, true); assert.deepEqual(leadVisibilityFilter(v), {});
  actor = { _id: memberId, role: "Sales Executive", teamLeader: leaderId }; permissions = { "leads:viewTeam": true };
  v = await loadLeadVisibility(memberId); assert.deepEqual(ids(v), [String(memberId), String(teammateId)].sort());
  actor = { _id: memberId, role: "Sales Executive" }; v = await loadLeadVisibility(memberId); assert.deepEqual(ids(v), []);
  actor = { _id: leaderId, role: "Admin" }; v = await loadLeadVisibility(leaderId); assert.equal(v.all, true);
  actor = null; assert.equal(await loadLeadVisibility(leaderId), null);
});
