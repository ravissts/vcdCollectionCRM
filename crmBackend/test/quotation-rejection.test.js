const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Quotation = require("../src/models/Quotation");
const controller = require("../src/controllers/quotationController");
const response = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });

test("quotation detail permits its submitting executive after reassignment across statuses", async (t) => {
  const creator = new mongoose.Types.ObjectId(); const id = new mongoose.Types.ObjectId();
  t.mock.method(Quotation, "aggregate", () => ({ readConcern: async () => [] }));
  let status = "Rejected"; let deleted = false;
  t.mock.method(Quotation, "findOne", (filter) => ({ populate() { return this; }, lean: async () => String(filter._id) === String(id) && String(filter.createdBy) === String(creator) && filter.isDeleted?.$ne === true && !deleted ? { _id: id, createdBy: creator, approvalStatus: status, everApproved: false, approvalHistory: [], rejectionReason: "Revise layout" } : null }));
  const request = (userId) => ({ user: { role: "Sales Executive", id: userId }, params: { id: String(id) } });
  let res;
  for (status of ["Rejected", "Pending", "Approved"]) {
    res = response(); await controller.getQuotationById(request(creator), res); assert.equal(res.code, 200); assert.equal(res.body.data.canEdit, false);
    if (status === "Rejected") assert.equal(res.body.data.rejectionReason, "Revise layout");
  }
  res = response(); await controller.getQuotationById(request(new mongoose.Types.ObjectId()), res); assert.equal(res.code, 404);
  res = response(); await controller.getQuotationById({ user: { role: "Sales Executive", id: creator }, params: { id: String(new mongoose.Types.ObjectId()) } }, res); assert.equal(res.code, 404);
  deleted = true; res = response(); await controller.getQuotationById(request(creator), res); assert.equal(res.code, 404);
  res = response(); await controller.getQuotationById({ user: { role: "Team Leader", id: creator }, params: { id: String(id) } }, res); assert.equal(res.code, 404);
});
