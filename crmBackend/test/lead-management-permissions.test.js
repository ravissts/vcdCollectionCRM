const { test } = require("node:test");
const assert = require("node:assert/strict");
const assignment = require("../src/services/leadAssignmentPermissions");

test("management permissions are independent, refreshed, and Admin has full access", async (t) => {
  let actor = { id: "actor", role: "Sales Executive", admin: false, permissions: {} };
  t.mock.method(assignment, "loadAssignmentAccess", async () => actor);
  const path = require.resolve("../src/services/leadManagementPermissions"); delete require.cache[path]; t.after(() => delete require.cache[path]);
  const { loadLeadManagement, managementKeys } = require(path);
  for (const [name, key] of Object.entries(managementKeys)) {
    actor.permissions = { [key]: true };
    const result = await loadLeadManagement("actor");
    for (const other of Object.keys(managementKeys)) assert.equal(result.permissions[other], other === name, `${name} vs ${other}`);
  }
  actor.permissions = {}; assert.ok(Object.values((await loadLeadManagement("actor")).permissions).every(value => !value));
  actor = { ...actor, role: "Admin", admin: true }; assert.ok(Object.values((await loadLeadManagement("actor")).permissions).every(Boolean));
  actor = null; assert.equal(await loadLeadManagement("actor"), null);
});

test("team lead detail excludes activity lookup without viewActivity", async (t) => {
  const Lead = require("../src/models/Lead");
  const { getTeamMemberLead } = require("../src/controllers/leadController");
  const mongoose = require("mongoose");
  let pipeline;
  t.mock.method(Lead, "aggregate", stages => { pipeline = stages; return { readConcern: async () => [] }; });
  const actor = new mongoose.Types.ObjectId(); const member = new mongoose.Types.ObjectId(); const lead = new mongoose.Types.ObjectId();
  const res = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });
  const req = { user: { id: actor, role: "Team Leader" }, params: { id: String(member), leadId: String(lead) }, managementAccess: { viewActivity: false } };
  await getTeamMemberLead(req, res());
  assert.ok(!pipeline.some(stage => stage.$lookup?.as === "activities"));
  assert.ok(pipeline.some(stage => Array.isArray(stage.$set?.activities)));
  req.managementAccess.viewActivity = true;
  await getTeamMemberLead(req, res());
  assert.ok(pipeline.some(stage => stage.$lookup?.as === "activities"));
});
