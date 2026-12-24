const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Lead = require("../src/models/Lead");
const LeadActivity = require("../src/models/LeadActivity");
const notifications = require("../src/services/notificationEvents");
const { updateLead, updateLeadFromDrawer } = require("../src/controllers/leadController");

test("only Admin full edit saves a valid changed budget and returns it in lead details", async (t) => {
  const id = new mongoose.Types.ObjectId();
  const previous = { _id: id, customerName: "Customer", estimatedProjectBudget: 250000 };
  let saved;
  t.mock.method(notifications, "ensureNotificationIndexes", async () => {});
  t.mock.method(Lead.db, "transaction", async (fn) => fn({}));
  t.mock.method(Lead, "findOne", () => ({ session: async () => previous }));
  t.mock.method(Lead, "findOneAndUpdate", async (filter, update) => {
    saved = update.$set.estimatedProjectBudget;
    return { ...previous, ...update.$set, populate: async function () { return this; } };
  });
  t.mock.method(LeadActivity, "create", async () => [{ _id: new mongoose.Types.ObjectId() }]);
  const call = async (role, budget, drawer = false) => {
    const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
    await (drawer ? updateLeadFromDrawer : updateLead)({ params: { id: String(id) }, user: { id: String(id), role }, body: { estimatedProjectBudget: budget }, managementAccess: { update: true }, headers: {} }, res);
    return res;
  };
  for (const role of ["Sales Executive", "Team Leader"]) assert.equal((await call(role, 275000)).statusCode, 403);
  assert.equal((await call("Admin", 275000, true)).statusCode, 403);
  assert.equal((await call("Admin", -1)).statusCode, 400);
  assert.equal((await call("Admin", "invalid")).statusCode, 400);
  const result = await call("Admin", "275000");
  assert.equal(result.statusCode, 200);
  assert.equal(saved, 275000);
  assert.equal(result.body.data.estimatedProjectBudget, 275000);
});
