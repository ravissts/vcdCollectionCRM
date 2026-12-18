import { test } from "node:test";
import assert from "node:assert/strict";
import { mayChangeAssignment, drawerAssignmentAccess } from "../src/components/leads/assignmentPermissions.js";

test("assignment controls distinguish assigning and reassigning", () => {
  assert.equal(mayChangeAssignment({ assign: true, reassign: false }, null), true);
  assert.equal(mayChangeAssignment({ assign: true, reassign: false }, "id"), false);
  assert.equal(mayChangeAssignment({ assign: false, reassign: true }, null), false);
  assert.equal(mayChangeAssignment({ assign: false, reassign: true }, "id"), true);
});

test("normal drawer limits Team Leader assignment to server-verified current team scope", () => {
  const base = { actorRole: "Team Leader", actorId: "leader", assignedId: "member", leadId: "lead", assignmentAccess: { assign: true, reassign: true }, hasUpdate: true };
  assert.deepEqual(drawerAssignmentAccess(base), { checkTeamScope: true, canAssign: false });
  assert.equal(drawerAssignmentAccess({ ...base, verifiedScope: { leadId: "lead", assignedId: "member" } }).canAssign, true);
  assert.equal(drawerAssignmentAccess({ ...base, verifiedScope: { leadId: "other", assignedId: "member" } }).canAssign, false);
  assert.equal(drawerAssignmentAccess({ ...base, verifiedScope: { leadId: "lead", assignedId: "other" } }).canAssign, false);
  assert.equal(drawerAssignmentAccess({ ...base, assignedId: "leader" }).canAssign, true);
  assert.equal(drawerAssignmentAccess({ ...base, assignedId: "" }).canAssign, false);
  assert.equal(drawerAssignmentAccess({ ...base, assignmentAccess: { assign: true, reassign: false }, verifiedScope: { leadId: "lead", assignedId: "member" } }).canAssign, false);
  assert.equal(drawerAssignmentAccess({ ...base, hasUpdate: false, verifiedScope: { leadId: "lead", assignedId: "member" } }).canAssign, false);
});
