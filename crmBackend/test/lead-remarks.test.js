const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Lead = require("../src/models/Lead");
const LeadActivity = require("../src/models/LeadActivity");
const events = require("../src/services/notificationEvents");
const controller = require("../src/controllers/leadController");
const response = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });

test("remarks append on each successful save and remain in activity history", async (t) => {
  const id = new mongoose.Types.ObjectId(); const actor = new mongoose.Types.ObjectId();
  let stored = { _id: id, remarks: "Earlier remark", leadStatus: "Pending", assignedSalesPerson: actor };
  const activities = [];
  t.mock.method(events, "ensureNotificationIndexes", async () => {});
  t.mock.method(Lead.db, "transaction", async (fn) => fn({}));
  t.mock.method(Lead, "findOne", () => ({ session: async () => ({ ...stored, populate: async function () { return this; } }) }));
  t.mock.method(Lead, "findOneAndUpdate", async (filter, update) => { stored = { ...stored, ...update.$set }; return { ...stored, populate: async function () { return this; } }; });
  t.mock.method(LeadActivity, "create", async ([activity]) => { activities.push(activity); return [{ _id: new mongoose.Types.ObjectId() }]; });
  async function update(role, remarks) {
    const res = response(); await controller.updateLeadFromDrawer({ user: { role, id: actor }, params: { id: String(id) }, body: { remarks } }, res); return res;
  }
  assert.equal((await update("Admin", "  First  ")).code, 200);
  assert.equal((await update("Sales Executive", "Second")).code, 200);
  assert.equal((await update("Admin", "Second")).code, 200);
  assert.equal(stored.remarks, "Earlier remark\nFirst\nSecond\nSecond");
  assert.equal(activities.length, 3);
  assert.equal(activities[1].changes[0].oldValue, "Earlier remark\nFirst");
  assert.equal(activities[1].changes[0].newValue, "Earlier remark\nFirst\nSecond");
  assert.equal((await update("Admin", "   ")).code, 200); assert.equal(activities.length, 3);
  assert.equal((await update("Admin", 42)).code, 400);
  assert.equal((await update("Team Leader", "Denied")).code, 403);
  assert.equal(stored.remarks, "Earlier remark\nFirst\nSecond\nSecond");
});
