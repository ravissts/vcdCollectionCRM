const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Lead = require("../src/models/Lead");
const Role = require("../src/models/Role");
const LeadActivity = require("../src/models/LeadActivity");
const events = require("../src/services/notificationEvents");
const { createLead } = require("../src/controllers/leadController");

const response = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });

test("lead creation validates optional email and alternate mobile", async (t) => {
  let saved;
  t.mock.method(Role, "findOne", () => ({ lean: async () => ({ permissions: { "leads:create": true } }) }));
  t.mock.method(events, "ensureNotificationIndexes", async () => {});
  t.mock.method(events, "notifyAdminsInTransaction", async () => {});
  t.mock.method(Lead.db, "transaction", async (operation) => operation({}));
  t.mock.method(Lead, "exists", () => ({ session: async () => false }));
  t.mock.method(Lead, "findOne", () => ({ select() { return this; }, sort() { return this; }, collation() { return this; }, session() { return this; }, lean: async () => null }));
  t.mock.method(Lead, "create", async ([data]) => { saved = data; return [new Lead(data)]; });
  t.mock.method(LeadActivity, "create", async () => [{ _id: new mongoose.Types.ObjectId() }]);
  const create = async (emailAddress, alternateContactNumber) => {
    const res = response();
    await createLead({ user: { role: "Admin", id: new mongoose.Types.ObjectId() }, headers: {}, body: { customerName: "Customer", mobileNumber: "9000000001", emailAddress, alternateContactNumber } }, res);
    return res;
  };
  for (const email of ["abc", "abc@test", "abc@.com", "abc@test..com", ".abc@test.com"]) {
    const res = await create(email);
    assert.equal(res.code, 400); assert.match(res.body.message, /valid email/i);
  }
  for (const email of [undefined, "", "   "]) {
    const res = await create(email);
    assert.equal(res.code, 201); assert.equal(saved.emailAddress, undefined);
  }
  const valid = await create("  Person+tag@Example.com  ");
  assert.equal(valid.code, 201); assert.equal(saved.emailAddress, "person+tag@example.com");
  for (const alternate of ["123456789", "123456789012", "123456789a", "12345-7890", " ", 9876543210]) {
    const res = await create(undefined, alternate);
    assert.equal(res.code, 400); assert.match(res.body.message, /alternate mobile.*10 or 11 digits/i);
  }
  for (const alternate of [undefined, "", "9876543210", "09876543210"]) {
    const res = await create(undefined, alternate);
    assert.equal(res.code, 201); assert.equal(saved.alternateContactNumber, alternate || undefined);
  }
});
