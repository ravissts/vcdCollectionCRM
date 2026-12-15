const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Material = require("../src/models/Material");
const Quotation = require("../src/models/Quotation");
const { deleteMaterial } = require("../src/controllers/materialController");
function response() { return { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } }; }

test("material deletion enforces Admin access and ID validation", async () => {
  const id = String(new mongoose.Types.ObjectId());
  for (const role of ["Team Leader", "Sales Executive"]) {
    const res = response(); await deleteMaterial({ user: { role }, params: { id } }, res); assert.equal(res.code, 403);
  }
  const res = response(); await deleteMaterial({ user: { role: "Admin" }, params: { id: "invalid" } }, res); assert.equal(res.code, 400);
});

test("material deletion blocks active and legacy quotation references but ignores soft-deleted ones", async (context) => {
  const id = new mongoose.Types.ObjectId();
  let found = true, records = [{ isDeleted: false }], deleted = 0;
  const session = {};
  context.mock.method(Material.db, "transaction", async (callback) => callback(session));
  context.mock.method(Material, "findOneAndUpdate", async (filter, update, options) => {
    assert.equal(String(filter._id), String(id)); assert.equal(options.session, session); assert.deepEqual(update, { $inc: { __v: 1 } });
    return found ? { _id: id } : null;
  });
  context.mock.method(Quotation, "exists", (filter) => {
    assert.deepEqual(filter.isDeleted, { $ne: true });
    assert.equal(String(filter["items.materialId"]), String(id));
    return { session: async (value) => { assert.equal(value, session); return records.some((record) => record.isDeleted !== true) ? { _id: id } : null; } };
  });
  context.mock.method(Material, "deleteOne", async (filter, options) => { assert.equal(options.session, session); deleted++; return { deletedCount: 1 }; });
  const req = { user: { role: "Admin" }, params: { id: String(id) } };
  let res = response(); await deleteMaterial(req, res); assert.equal(res.code, 409); assert.equal(res.body.code, "MATERIAL_REFERENCED"); assert.equal(deleted, 0);
  records = [{ isDeleted: true }, {}]; res = response(); await deleteMaterial(req, res); assert.equal(res.code, 409); assert.equal(deleted, 0);
  records = [{ isDeleted: true }]; res = response(); await deleteMaterial(req, res); assert.equal(res.code, 200); assert.equal(deleted, 1);
  found = false; res = response(); await deleteMaterial(req, res); assert.equal(res.code, 404); assert.equal(deleted, 1);
});
