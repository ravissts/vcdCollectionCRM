const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Lead = require("../src/models/Lead");
const Activity = require("../src/models/LeadActivity");
const events = require("../src/services/notificationEvents");
const { updateLead, updateLeadFromDrawer } = require("../src/controllers/leadController");
const response = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });

test("lead update endpoints check each changed field permission independently", async (t) => {
  const id = new mongoose.Types.ObjectId(); const actor = new mongoose.Types.ObjectId(); let writes = 0;
  const previous = { _id: id, assignedSalesPerson: actor, customerName: "Before", expectedStartDate: null, leadStatus: "Pending", remarks: "", requirements: {}, populate: async function () { return this; } };
  t.mock.method(events, "ensureNotificationIndexes", async () => {});
  t.mock.method(events, "notifyAdminsInTransaction", async () => {});
  t.mock.method(Lead.db, "transaction", async fn => fn({}));
  t.mock.method(Lead, "findOne", () => ({ session: async () => previous }));
  t.mock.method(Lead, "findOneAndUpdate", async (_filter, change) => { writes++; return { ...previous, ...change.$set, populate: async function () { return this; } }; });
  t.mock.method(Activity, "create", async ([record]) => [{ ...record, _id: new mongoose.Types.ObjectId() }]);
  const fields = [["update", { expectedStartDate: "2027-01-01" }], ["updateStatus", { leadStatus: "Won" }], ["addNotes", { remarks: "Note" }], ["updateRequirements", { requirements: { customerRequirements: "Kitchen" } }]];
  async function request(body, access, drawer = false) { const res = response(); await (drawer ? updateLeadFromDrawer : updateLead)({ user: { id: actor, role: "Sales Executive" }, params: { id: String(id) }, body, managementAccess: access, headers: {} }, res); return res; }
  for (const [permission, body] of fields) {
    assert.equal((await request(body, {})).code, 403, permission);
    assert.equal((await request(body, { [permission]: true })).code, 200, permission);
    const other = fields.find(([name]) => name !== permission)[0];
    assert.equal((await request(body, { [other]: true })).code, 403, `${other} cannot grant ${permission}`);
  }
  assert.equal((await request({ requirementDescription: "New brief" }, {})).code, 403);
  assert.equal((await request({ requirementDescription: "New brief" }, { updateRequirements: true })).code, 200);
  assert.equal((await request({ leadStatus: "Won", remarks: "Note" }, { updateStatus: true })).code, 403);
  assert.equal((await request({ leadStatus: "Won", remarks: "Note" }, { updateStatus: true, addNotes: true })).code, 200);
  assert.equal((await request({ remarks: "Note" }, {}, true)).code, 403);
  assert.equal((await request({ remarks: "Note" }, { addNotes: true }, true)).code, 200);
  previous.leadStatus = "Won";
  assert.equal((await request({ leadStatus: "Lost" }, { updateStatus: true })).code, 403);
  assert.equal(writes, 7);
});
