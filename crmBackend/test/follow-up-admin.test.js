const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Lead = require("../src/models/Lead");
const FollowUp = require("../src/models/FollowUp");
const LeadActivity = require("../src/models/LeadActivity");
const { createFollowUp, updateFollowUp } = require("../src/controllers/followUpController");
const response = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });
const id = () => new mongoose.Types.ObjectId();
const reqBody = (leadId) => ({ leadId: String(leadId), followUpDate: "2026-12-16", followUpTime: "12:30", followUpType: "Call", discussionNotes: "Discussion" });
function mockSession(t) { t.mock.method(mongoose, "startSession", async () => ({ withTransaction: async (fn) => fn(), endSession: async () => {} })); }

test("Admin creates a pending follow-up for any existing lead while sales remain assignment-scoped", async (t) => {
  const actor = id(); const leadId = id(); let filter; let created;
  mockSession(t);
  t.mock.method(Lead, "findOneAndUpdate", (query) => { filter = query; return { select() { return this; }, session: async () => ({ _id: leadId }) }; });
  t.mock.method(FollowUp, "create", async ([doc]) => { created = doc; return [{ ...doc, status: "Pending" }]; });
  t.mock.method(LeadActivity, "create", async () => []);
  for (const role of ["Admin", "Sales Executive"]) {
    const res = response(); await createFollowUp({ user: { role, id: actor }, body: reqBody(leadId) }, res);
    assert.equal(res.code, 201); assert.equal(res.body.data.status, "Pending"); assert.equal(String(created.createdBy), String(actor));
    assert.equal(Object.hasOwn(filter, "assignedSalesPerson"), role === "Sales Executive");
  }
  const denied = response(); await createFollowUp({ user: { role: "Team Leader", id: actor }, body: reqBody(leadId) }, denied); assert.equal(denied.code, 403);
});

test("Admin can update another creator's follow-up; sales access stays scoped and Team Leader is read-only", async (t) => {
  const actor = id(); const leadId = id(); const followId = id(); let followFilter; let leadFilter;
  mockSession(t);
  t.mock.method(FollowUp, "findOne", (query) => { followFilter = query; return { session: async () => ({ leadId, followUpType: "Call", status: "Pending", discussionNotes: "Notes", save: async () => {} }) }; });
  t.mock.method(Lead, "findOneAndUpdate", (query) => { leadFilter = query; return { select() { return this; }, session: async () => ({ _id: leadId }) }; });
  let actions = []; t.mock.method(LeadActivity, "create", async ([entry]) => { actions.push(entry.action); });
  for (const role of ["Admin", "Sales Executive"]) {
    actions = [];
    const res = response(); await updateFollowUp({ user: { role, id: actor }, params: { id: String(followId) }, body: { status: "Completed" } }, res);
    assert.equal(res.code, 200); assert.equal(res.body.data.status, "Completed");
    assert.equal(Object.hasOwn(followFilter, "createdBy"), role === "Sales Executive");
    assert.equal(Object.hasOwn(leadFilter, "assignedSalesPerson"), role === "Sales Executive");
    assert.deepEqual(actions, ["FOLLOW_UP_COMPLETED", "CUSTOMER_CONTACTED"]);
  }
  const denied = response(); await updateFollowUp({ user: { role: "Team Leader", id: actor }, params: { id: String(followId) }, body: { status: "Completed" } }, denied); assert.equal(denied.code, 403);
});


test("Admin can reschedule an existing follow-up with existing validation and activity", async (t) => {
  const actor = id(); const leadId = id(); const followId = id(); let action;
  mockSession(t);
  t.mock.method(FollowUp, "findOne", () => ({ session: async () => ({ leadId, followUpDate: new Date("2026-12-16"), followUpTime: "09:00", followUpType: "Meeting", status: "Pending", discussionNotes: "Notes", save: async () => {} }) }));
  t.mock.method(Lead, "findOneAndUpdate", () => ({ select() { return this; }, session: async () => ({ _id: leadId }) }));
  t.mock.method(LeadActivity, "create", async ([entry]) => { action = entry.action; });
  const res = response(); await updateFollowUp({ user: { role: "Admin", id: actor }, params: { id: String(followId) }, body: { followUpDate: "2026-12-17", followUpTime: "10:00", status: "Rescheduled" } }, res);
  assert.equal(res.code, 200); assert.equal(res.body.data.status, "Rescheduled"); assert.equal(action, "FOLLOW_UP_RESCHEDULED");
});
