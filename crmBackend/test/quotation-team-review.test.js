const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Quotation = require("../src/models/Quotation");
const Lead = require("../src/models/Lead");
const User = require("../src/models/User");
const Notification = require("../src/models/Notification");
const events = require("../src/services/notificationEvents");
const controller = require("../src/controllers/quotationController");
const response = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });

test("team quotation listing scopes linked assignees and disables team quotation editing", async (t) => {
  const leader = new mongoose.Types.ObjectId(), member = new mongoose.Types.ObjectId();
  let pipeline;
  t.mock.method(Quotation, "aggregate", stages => { pipeline = stages; return { readConcern: async () => [{ leadId: { assignedSalesPerson: member }, approvalStatus: "Pending" }] }; });
  let res = response(); await controller.getAllQuotations({ user: { role: "Team Leader", id: leader }, teamQuotationReview: true }, res);
  assert.equal(res.code, 200); assert.equal(res.body.data[0].canEdit, false);
  const team = pipeline.find(stage => stage.$lookup?.as === "teamAssignee");
  assert.equal(String(team.$lookup.pipeline[0].$match.teamLeader), String(leader));
  assert.equal(team.$lookup.pipeline[0].$match.role, "Sales Executive");
  assert.ok(pipeline.some(stage => stage.$match?.$expr));
  res = response(); await controller.getAllQuotations({ user: { role: "Team Leader", id: leader }, teamQuotationReview: false }, res);
  assert.equal(pipeline.some(stage => stage.$lookup?.as === "teamAssignee"), false);
});

test("team review checks current linked member and assignment workspace before approval or rejection", async (t) => {
  const leader = new mongoose.Types.ObjectId(), member = new mongoose.Types.ObjectId(), id = new mongoose.Types.ObjectId(), leadId = new mongoose.Types.ObjectId(), workspace = new mongoose.Types.ObjectId();
  let linked = true, currentWorkspace = true, writes = 0;
  const quote = { _id: id, leadId, assignmentWorkspace: workspace, __v: 0, approvalStatus: "Pending", createdBy: member, quotationId: "QT-1" };
  t.mock.method(Quotation.db, "transaction", async fn => fn({}));
  t.mock.method(Quotation, "findOne", () => ({ session() { return this; }, lean: async () => quote }));
  t.mock.method(Lead, "findOne", filter => ({ select() { return this; }, session() { return this; }, lean: async () => currentWorkspace && String(filter.assignmentWorkspace) === String(workspace) ? { assignedSalesPerson: member } : null }));
  t.mock.method(User, "findOneAndUpdate", filter => ({ select() { return this; }, lean: async () => linked && String(filter._id) === String(member) && String(filter.teamLeader) === String(leader) ? { _id: member } : null }));
  t.mock.method(Lead, "updateOne", async filter => ({ matchedCount: String(filter.assignedSalesPerson) === String(member) && currentWorkspace ? 1 : 0 }));
  t.mock.method(User, "findOne", () => ({ select() { return this; }, session() { return this; }, lean: async () => ({ _id: leader, name: "Leader" }) }));
  t.mock.method(User, "find", () => ({ select() { return this; }, session() { return this; }, lean: async () => [] }));
  t.mock.method(Quotation, "findOneAndUpdate", async () => { writes++; return quote; });
  t.mock.method(Notification, "init", async () => {});
  for (const name of ["ensureNotificationIndexes", "notifyAdminsInTransaction", "notifySalesExecutiveInTransaction", "notifyQuotationRejected"]) t.mock.method(events, name, async () => {});
  const request = (reject = false, teamQuotationReview = true) => ({ user: { id: leader, role: "Team Leader" }, teamQuotationReview, params: { id: String(id) }, body: { expectedVersion: 0, ...(reject ? { reason: "Revise" } : {}) } });
  for (const reject of [false, true]) {
    const fn = reject ? controller.rejectQuotation : controller.approveQuotation;
    let res = response(); await fn(request(reject), res); assert.equal(res.code, 200);
    linked = false; res = response(); await fn(request(reject), res); assert.equal(res.code, 404); linked = true;
    currentWorkspace = false; res = response(); await fn(request(reject), res); assert.equal(res.code, 404); currentWorkspace = true;
    res = response(); await fn(request(reject, false), res); assert.equal(res.code, 404);
  }
  assert.equal(writes, 2);
});
