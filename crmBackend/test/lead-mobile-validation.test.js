const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Lead = require("../src/models/Lead");
const Role = require("../src/models/Role");
const LeadActivity = require("../src/models/LeadActivity");
const events = require("../src/services/notificationEvents");
const controller = require("../src/controllers/leadController");
const response = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });

test("create rejects malformed mobile numbers before saving", async (t) => {
  t.mock.method(Role, "findOne", () => ({ lean: async () => ({ permissions: { "leads:create": true } }) }));
  for (const mobileNumber of ["123456789", "123456789012", "12345a7890", "+919876543210", "98765-43210", " 9876543210", 9876543210]) {
    const res = response(); await controller.createLead({ user: { role: "Admin" }, body: { customerName: "Customer", mobileNumber } }, res);
    assert.equal(res.code, 400); assert.match(res.body.message, /10 or 11 digits/);
  }
});

test("edit rejects malformed numbers and accepts a valid 10-digit number", async (t) => {
  const id = new mongoose.Types.ObjectId(); const actor = new mongoose.Types.ObjectId(); let writes = 0;
  const previous = { _id: id, mobileNumber: "9876543210", leadStatus: "New", assignedSalesPerson: null, populate: async function () { return this; } };
  t.mock.method(events, "ensureNotificationIndexes", async () => {});
  t.mock.method(Lead.db, "transaction", async (fn) => fn({}));
  t.mock.method(Lead, "findOne", () => ({ session: async () => previous }));
  t.mock.method(Lead, "exists", (filter) => ({ session: async () => {
    assert.equal(String(filter._id.$ne), String(id));
    return filter.mobileNumber === "09876543210" || Boolean(filter.emailAddress);
  } }));
  t.mock.method(Lead, "findOneAndUpdate", async (filter, update) => { writes++; return { ...previous, ...update.$set, populate: async function () { return this; } }; });
  t.mock.method(LeadActivity, "create", async () => [{ _id: new mongoose.Types.ObjectId() }]);
  for (const mobileNumber of ["123", "123456789012", "98765x3210", "+919876543210", null]) {
    const res = response(); await controller.updateLead({ user: { role: "Admin", id: actor }, params: { id: String(id) }, managementAccess: { update: true }, body: { mobileNumber } }, res);
    assert.equal(res.code, 400); assert.match(res.body.message, /10 or 11 digits/);
  }
  for (const [body, status] of [[{ alternateContactNumber: "123 4567890" }, 400], [{ mobileNumber: "09876543210" }, 409], [{ emailAddress: "used@example.com" }, 409]]) {
    const res = response();
    await controller.updateLead({ user: { role: "Admin", id: actor }, params: { id: String(id) }, managementAccess: { update: true }, body }, res);
    assert.equal(res.code, status);
  }
  assert.equal(writes, 0);
  const res = response(); await controller.updateLead({ user: { role: "Admin", id: actor }, params: { id: String(id) }, managementAccess: { update: true }, body: { mobileNumber: "0123456789", alternateContactNumber: "01234567890" } }, res);
  assert.equal(res.code, 200); assert.equal(res.body.data.mobileNumber, "0123456789"); assert.equal(writes, 1);
});
