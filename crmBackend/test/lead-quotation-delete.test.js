const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Lead = require("../src/models/Lead");
const Quotation = require("../src/models/Quotation");
const { deleteLead } = require("../src/controllers/leadController");
const response = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });

test("lead deletion blocks active and legacy quotations but ignores deleted and unrelated quotations", async (t) => {
  const id = new mongoose.Types.ObjectId(), other = new mongoose.Types.ObjectId(), actor = new mongoose.Types.ObjectId();
  const session = {}; let exists = true, deleted = 0, records = [];
  t.mock.method(Lead.db, "transaction", async fn => fn(session));
  t.mock.method(Lead, "findOneAndUpdate", async (filter, update, options) => {
    assert.equal(String(filter._id), String(id)); assert.deepEqual(update, { $inc: { __v: 1 } }); assert.equal(options.session, session);
    return exists ? { _id: id } : null;
  });
  t.mock.method(Quotation, "exists", filter => ({ session: async value => {
    assert.equal(value, session); assert.equal(String(filter.leadId), String(id)); assert.deepEqual(filter.isDeleted, { $ne: true });
    return records.some(item => String(item.leadId) === String(id) && item.isDeleted !== true) ? { _id: id } : null;
  } }));
  t.mock.method(Lead, "deleteOne", async (filter, options) => { assert.equal(String(filter._id), String(id)); assert.equal(options.session, session); deleted++; return { deletedCount: 1 }; });
  const request = { user: { role: "Admin", id: actor }, params: { id: String(id) } };
  for (const quotation of [{ leadId: id, isDeleted: false }, { leadId: id }]) {
    records = [quotation]; const res = response(); await deleteLead(request, res);
    assert.equal(res.code, 409); assert.match(res.body.message, /active quotation/i); assert.equal(deleted, 0);
  }
  records = [{ leadId: id, isDeleted: true }, { leadId: other, isDeleted: false }];
  let res = response(); await deleteLead(request, res); assert.equal(res.code, 200); assert.equal(deleted, 1);
  exists = false; res = response(); await deleteLead(request, res); assert.equal(res.code, 404); assert.equal(deleted, 1);
  res = response(); await deleteLead({ ...request, params: { id: "invalid" } }, res); assert.equal(res.code, 400);
});
