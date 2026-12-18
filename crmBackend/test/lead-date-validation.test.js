const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Lead = require("../src/models/Lead");
const Role = require("../src/models/Role");
const LeadActivity = require("../src/models/LeadActivity");
const events = require("../src/services/notificationEvents");
const { createLead } = require("../src/controllers/leadController");

const response = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });

test("lead creation validates optional calendar dates before saving", async (t) => {
  let saved;
  t.mock.method(Role, "findOne", () => ({ lean: async () => ({ permissions: { "leads:create": true } }) }));
  t.mock.method(events, "ensureNotificationIndexes", async () => {});
  t.mock.method(events, "notifyAdminsInTransaction", async () => {});
  t.mock.method(Lead.db, "transaction", async operation => operation({}));
  t.mock.method(Lead, "exists", () => ({ session: async () => false }));
  t.mock.method(Lead, "findOne", () => ({ select() { return this; }, sort() { return this; }, collation() { return this; }, session() { return this; }, lean: async () => null }));
  t.mock.method(Lead, "create", async ([data]) => { saved = data; return [new Lead(data)]; });
  t.mock.method(LeadActivity, "create", async () => [{ _id: new mongoose.Types.ObjectId() }]);
  const create = async (body) => {
    const res = response();
    await createLead({ user: { role: "Admin", id: new mongoose.Types.ObjectId() }, headers: {}, body: { customerName: "Customer", mobileNumber: "9000000001", ...body } }, res);
    return res;
  };
  for (const [field, label] of [["expectedStartDate", /expected start date/i], ["enquiryDate", /date of enquiry/i]]) {
    for (const value of ["2026-02-30", "2026-13-10", "2026-04-31", "2025-02-29", "2026-02-30T00:00:00.000Z", "not-a-date", 123]) {
      saved = null;
      const res = await create({ [field]: value });
      assert.equal(res.code, 400); assert.match(res.body.message, label); assert.equal(saved, null);
    }
    for (const value of ["2024-02-29", "2026-04-30", "2024-02-29T00:00:00.000Z"]) {
      const res = await create({ [field]: value });
      assert.equal(res.code, 201); assert.equal(saved[field], value);
    }
    for (const value of [undefined, null, ""]) {
      const res = await create({ [field]: value });
      assert.equal(res.code, 201); assert.equal(saved[field], undefined);
    }
  }
});
