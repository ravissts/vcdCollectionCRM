const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const controller = require("../src/controllers/quotationController");
const Quotation = require("../src/models/Quotation");
const Lead = require("../src/models/Lead");
const Material = require("../src/models/Material");
const response = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });

test("quotation saves independent converted measurements and recalculates edits", async (context) => {
  context.mock.method(require("../src/services/notificationEvents"), "ensureNotificationIndexes", async () => {});
  context.mock.method(require("../src/services/notificationEvents"), "notifyAdminsInTransaction", async () => {});
  const id = new mongoose.Types.ObjectId();
  context.mock.method(Quotation.db, "transaction", async (callback) => callback({}));
  context.mock.method(Material, "find", () => ({ lean: async () => [{ _id: id, materialName: "Board", materialCategory: "Boards", purchasePrice: 10, gstRate: 0 }] }));
  context.mock.method(Material, "updateOne", async () => ({ matchedCount: 1 }));
  context.mock.method(Lead, "findOneAndUpdate", () => ({ lean: async () => ({ _id: id, customerName: "Customer" }) }));
  let saved;
  context.mock.method(Quotation.prototype, "save", async function () { saved = this; return this; });
  const items = [
    { materialId: String(id), calculationMethod: "AREA", dimensionUnit: "CM", unitOfMeasurement: "Sq.m", measurementValues: { length: 100, width: 200, requiredQuantity: 3 } },
    { materialId: String(id), calculationMethod: "VOLUME", dimensionUnit: "Inches", unitOfMeasurement: "Cft", measurementValues: { length: 12, width: 24, height: 36, requiredQuantity: 2 } },
    { materialId: String(id), calculationMethod: "FIXED", dimensionUnit: "", unitOfMeasurement: "Job", measurementValues: { quantity: 4 } },
  ];
  let res = response();
  await controller.createQuotation({ user: { role: "Admin", id }, body: { leadId: String(id), items } }, res);
  assert.equal(res.code, 201);
  assert.ok(Math.abs(saved.items[0].quantity - 6) < 1e-10);
  assert.ok(Math.abs(saved.items[1].quantity - 12) < 1e-10);
  assert.equal(saved.items[2].quantity, 4);
  assert.deepEqual(saved.items.map((item) => item.estimatedAmount), [60, 120, 40]);
  assert.equal(saved.totalGst, 39.6);
  assert.equal(saved.totalEstimatedCost, 259.6);
  assert.equal(saved.items[0].measurementSnapshot.sectionGst, true);
  assert.equal(saved.items[0].measurementValues.get("requiredQuantity"), 3);
  assert.equal(saved.items[0].measurementSnapshot.dimensionUnit, "CM");
  assert.equal(saved.items[2].unitOfMeasurement, "Job");
  context.mock.method(Quotation, "findOne", () => ({ session: () => ({ lean: async () => ({ _id: id, leadId: id, __v: 0, approvalStatus: "Pending", discountAmount: 0, additionalCharges: 0, items: [saved.items[0].toObject({ flattenMaps: true })] }) }) }));
  let captured;
  context.mock.method(Quotation, "findOneAndUpdate", async (filter, update) => { captured = update.$set; return captured; });
  res = response();
  await controller.updateQuotation({ user: { role: "Admin", id }, params: { id: String(id) }, body: { expectedVersion: 0, items: [{ itemId: String(saved.items[0]._id), calculationMethod: "AREA", dimensionUnit: "Feet", unitOfMeasurement: "Sq.ft", measurementValues: { length: 3, width: 4, requiredQuantity: 2 } }] } }, res);
  assert.equal(res.code, 200);
  assert.equal(captured.items[0].quantity, 24);
  assert.equal(captured.items[0].estimatedAmount, 240);
  assert.equal(captured.totalGst, 43.2);
  assert.equal(captured.totalEstimatedCost, 283.2);
  assert.equal(captured.items[0].measurementValues.requiredQuantity, 2);
  assert.equal(captured.items[0].measurementSnapshot.dimensionUnit, "Feet");
  res = response();
  await controller.createQuotation({ user: { role: "Admin", id }, body: { leadId: String(id), items: [{ ...items[0], unitOfMeasurement: "Job" }] } }, res);
  assert.equal(res.code, 400);
  res = response();
  await controller.createQuotation({ user: { role: "Admin", id }, body: { leadId: String(id), items: [{ ...items[0], measurementValues: { length: 100, width: 200, requiredQuantity: 0 } }] } }, res);
  assert.equal(res.code, 400);
});
