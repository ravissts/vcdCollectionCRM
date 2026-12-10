const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { calculateQuotation } = require("../src/services/quotationCalculations");
const controller = require("../src/controllers/quotationController");
const Lead = require("../src/models/Lead");
const Material = require("../src/models/Material");
const Quotation = require("../src/models/Quotation");
const { hasApprovalEvidence } = require("../src/migrateQuotationWorkflow");

function response() {
  return { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
}

test("allocates fixed discounts exactly and rounds GST per row", () => {
  const result = calculateQuotation([
    { quantity: 1, estimatedRate: 1, gstRate: 5 },
    { quantity: 1, estimatedRate: 1, gstRate: 18 },
    { quantity: 1, estimatedRate: 1, gstRate: 0 },
  ], 0.01, 0.25);
  assert.deepEqual(result.items.map((item) => item.allocatedDiscount), [0.01, 0, 0]);
  assert.deepEqual(result.items.map((item) => item.gstAmount), [0.05, 0.18, 0]);
  assert.equal(result.totalEstimatedCost, 3.47);
  assert.equal(calculateQuotation([{ quantity: 1, estimatedRate: 1.005, gstRate: 0 }], 0, 0).subtotal, 1.01);
});

test("rejects invalid amounts, zero quantity and excessive discount", () => {
  for (const item of [
    { quantity: 0, estimatedRate: 1, gstRate: 0 },
    { quantity: 1, estimatedRate: Infinity, gstRate: 0 },
    { quantity: 1, estimatedRate: 1, gstRate: -1 },
    { quantity: 1, estimatedRate: "1", gstRate: 0 },
  ]) assert.throws(() => calculateQuotation([item], 0, 0), { status: 400 });
  assert.throws(() => calculateQuotation([{ quantity: 1, estimatedRate: 1, gstRate: 0 }], 1.01, 0), { status: 400 });
  assert.throws(() => calculateQuotation([{ quantity: 1, estimatedRate: 1, gstRate: 0 }], 0, -1), { status: 400 });
});

test("restricts creation and refuses frontend snapshots or calculated fields", async () => {
  const id = new mongoose.Types.ObjectId().toString();
  let res = response();
  await controller.createQuotation({ user: { role: "Admin" }, body: {} }, res);
  assert.equal(res.code, 403);
  res = response();
  await controller.createQuotation({ user: { role: "Sales Executive" }, body: { leadId: id, items: [{ materialId: id, quantity: 1, gstRate: 0 }] } }, res);
  assert.equal(res.code, 400);
});

test("uses assigned lead and active material snapshots when creating", async (context) => {
  const leadId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const materialId = new mongoose.Types.ObjectId();
  context.mock.method(Quotation.db, "transaction", async (callback) => callback({}));
  context.mock.method(Lead, "findOneAndUpdate", (filter) => ({ lean: async () => {
    assert.equal(String(filter.assignedSalesPerson), String(userId));
    return { _id: leadId, customerName: "Customer", requirementDescription: "Kitchen", requirements: { areaSqFt: 50 } };
  } }));
  context.mock.method(Material, "find", (filter) => ({ lean: async () => {
    assert.equal(filter.materialStatus, "Active");
    return [{ _id: materialId, materialName: "Board", materialCategory: "Boards", unitOfMeasurement: "Sheet", sellingPrice: 10, gstRate: 18 }];
  } }));
  let saved;
  context.mock.method(Quotation.prototype, "save", async function () { saved = this; return this; });
  const res = response();
  await controller.createQuotation({ user: { id: userId, role: "Sales Executive" }, body: { leadId: String(leadId), items: [{ materialId: String(materialId), quantity: 2 }], discountAmount: 1 } }, res);
  assert.equal(res.code, 201);
  assert.equal(saved.items[0].estimatedRate, 10);
  assert.equal(saved.items[0].gstRate, 18);
  assert.equal(saved.totalEstimatedCost, 22.42);
  assert.equal(saved.requirement, "Kitchen");
  assert.equal(saved.estimatedArea, 50);
});

test("limits list and detail to directly assigned lead IDs", async (context) => {
  const leadId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const quotationId = new mongoose.Types.ObjectId();
  context.mock.method(Quotation, "aggregate", (pipeline) => {
    assert.equal(String(pipeline.find((stage) => stage.$match?.["assignedLead.assignedSalesPerson"]).$match["assignedLead.assignedSalesPerson"]), String(userId));
    return { readConcern: async (level) => { assert.equal(level, "snapshot"); return []; } };
  });
  for (const role of ["Team Leader", "Sales Executive"]) {
    let res = response();
    await controller.getAllQuotations({ user: { role, id: userId } }, res);
    assert.equal(res.code, 200);
    res = response();
    await controller.getQuotationById({ user: { role, id: userId }, params: { id: String(quotationId) } }, res);
    assert.equal(res.code, 404);
  }
});

test("does not create a quotation for an unassigned lead", async (context) => {
  const id = new mongoose.Types.ObjectId();
  context.mock.method(Quotation.db, "transaction", async (callback) => callback({}));
  context.mock.method(Lead, "findOneAndUpdate", () => ({ lean: async () => null }));
  context.mock.method(Material, "find", () => ({ lean: async () => [{ _id: id, sellingPrice: 5, gstRate: 0 }] }));
  const res = response();
  await controller.createQuotation({ user: { role: "Sales Executive", id }, body: { leadId: String(id), items: [{ materialId: String(id), quantity: 1 }] } }, res);
  assert.equal(res.code, 404);
});

test("requires GST to be present on the material master", async (context) => {
  const id = new mongoose.Types.ObjectId();
  context.mock.method(Material, "find", () => ({ lean: async () => [{ _id: id, sellingPrice: 5 }] }));
  const res = response();
  await controller.createQuotation({ user: { role: "Sales Executive", id }, body: { leadId: String(id), items: [{ materialId: String(id), quantity: 1 }] } }, res);
  assert.equal(res.code, 400);
  assert.match(res.body.message, /GST rate is missing/);
});

test("workflow endpoints reject unauthorized roles and protected input", async () => {
  const id = new mongoose.Types.ObjectId().toString();
  let res = response();
  await controller.approveQuotation({ user: { role: "Sales Executive" }, params: { id }, body: { expectedVersion: 0 } }, res);
  assert.equal(res.code, 403);
  for (const role of ["Team Leader", "Sales Executive"]) {
    res = response();
    await controller.deleteQuotation({ user: { role }, params: { id }, body: { expectedVersion: 0 } }, res);
    assert.equal(res.code, 403);
  }
  for (const field of ["everApproved", "approvalHistory", "isDeleted", "approvedBy", "createdBy"]) {
    res = response();
    await controller.updateQuotation({ user: { role: "Sales Executive" }, params: { id }, body: { expectedVersion: 0, items: [{ materialId: id, quantity: 1 }], [field]: true } }, res);
    assert.equal(res.code, 400);
  }
});

test("legacy and inconsistent approval evidence never exposes Sales Executive edit permission", async (context) => {
  const userId = new mongoose.Types.ObjectId();
  const records = [
    { approvalStatus: "Pending", everApproved: false, approvalHistory: [] },
    { approvalStatus: "Pending", approvalHistory: [] },
    { approvalStatus: "Pending", everApproved: false, approvalHistory: [], approvedBy: userId },
    { approvalStatus: "Pending", everApproved: false, approvalHistory: [], approvedAt: new Date() },
    { approvalStatus: "Pending", everApproved: false, approvalHistory: [{ status: "Approved" }] },
    { approvalStatus: "Approved", everApproved: false, approvalHistory: [] },
  ];
  context.mock.method(Quotation, "aggregate", () => ({ readConcern: async () => records }));
  const res = response();
  await controller.getAllQuotations({ user: { id: userId, role: "Sales Executive" } }, res);
  assert.equal(res.code, 200);
  assert.deepEqual(res.body.data.map((record) => record.canEdit), [true, false, false, false, false, false]);
});

test("migration review detects existing approval evidence", () => {
  assert.equal(hasApprovalEvidence({}), false);
  for (const evidence of [{ approvalStatus: "Approved" }, { everApproved: true }, { approvedBy: "user" }, { approvedAt: new Date() }, { approvalHistory: [{}] }]) {
    assert.equal(hasApprovalEvidence(evidence), true);
  }
});

test("quotation edits preserve identity, snapshots and approval history across permitted roles", async (context) => {
  const quotationId = new mongoose.Types.ObjectId();
  const leadId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const originalMaterialId = new mongoose.Types.ObjectId();
  const addedMaterialId = new mongoose.Types.ObjectId();
  const firstItemId = new mongoose.Types.ObjectId();
  const removedItemId = new mongoose.Types.ObjectId();
  let current = {
    _id: quotationId, __v: 2, quotationId: "QT-00001", leadId,
    approvalStatus: "Pending", everApproved: false, approvalHistory: [],
    discountAmount: 0, additionalCharges: 0, salespersonRemarks: "Original",
    items: [
      { _id: firstItemId, materialId: originalMaterialId, materialName: "Saved name", materialCategory: "Saved category", unitOfMeasurement: "Sheet", specifications: { Grade: "A" }, quantity: 1, estimatedRate: 10, gstRate: 18 },
      { _id: removedItemId, materialId: originalMaterialId, materialName: "Removed", materialCategory: "Saved category", unitOfMeasurement: "Sheet", quantity: 1, estimatedRate: 10, gstRate: 18 },
    ],
  };
  let captured;
  context.mock.method(Quotation.db, "transaction", async (callback) => callback({}));
  context.mock.method(Quotation, "findOne", () => ({ session: () => ({ lean: async () => current }) }));
  context.mock.method(Lead, "updateOne", async (filter) => {
    assert.equal(String(filter.assignedSalesPerson), String(userId));
    return { matchedCount: 1 };
  });
  context.mock.method(Material, "findOne", () => ({ session: () => ({ lean: async () => ({
    _id: addedMaterialId, materialName: "New material", materialCategory: "New category", unitOfMeasurement: "Nos", sellingPrice: 5, gstRate: 5,
  }) }) }));
  context.mock.method(Quotation, "findOneAndUpdate", async (filter, update) => {
    captured = { filter, update };
    return { ...current, ...update.$set };
  });

  const body = { expectedVersion: 2, items: [{ itemId: String(firstItemId), quantity: 3, estimatedRate: 12 }, { materialId: String(addedMaterialId), quantity: 2 }], discountAmount: 0, additionalCharges: 0 };
  for (const role of ["Sales Executive", "Team Leader", "Admin"]) {
    const res = response();
    await controller.updateQuotation({ user: { role, id: userId }, params: { id: String(quotationId) }, body }, res);
    assert.equal(res.code, 200, role);
    assert.equal(String(captured.filter._id), String(quotationId));
    assert.equal(res.body.data.quotationId, "QT-00001");
    assert.deepEqual(captured.update.$set.items.map((item) => item.materialName), ["Saved name", "New material"]);
    assert.deepEqual(captured.update.$set.items[0].specifications, { Grade: "A" });
    assert.equal(captured.update.$set.items[0].quantity, 3);
    assert.equal(captured.update.$set.items[0].estimatedRate, 12);
    assert.equal(captured.update.$set.items[1].estimatedRate, 5);
    assert.equal(captured.update.$set.totalEstimatedCost, 52.98);
    assert.equal(Object.hasOwn(captured.update.$set, "approvalHistory"), false);
  }

  current = { ...current, approvalStatus: "Approved", everApproved: true, approvalHistory: [{ approverName: "Approver" }] };
  for (const role of ["Team Leader", "Admin"]) {
    const res = response();
    await controller.updateQuotation({ user: { role, id: userId }, params: { id: String(quotationId) }, body }, res);
    assert.equal(res.code, 200, role);
    assert.equal(captured.update.$set.approvalStatus, "Pending");
    assert.equal(captured.update.$set.everApproved, true);
    assert.equal(Object.hasOwn(captured.update.$set, "approvalHistory"), false);
  }
  for (const status of ["Approved", "Pending"]) {
    current = { ...current, approvalStatus: status };
    const res = response();
    await controller.updateQuotation({ user: { role: "Sales Executive", id: userId }, params: { id: String(quotationId) }, body }, res);
    assert.equal(res.code, 403, status);
  }
});

test("quotation editing rejects users without direct lead assignment", async (context) => {
  const id = new mongoose.Types.ObjectId();
  context.mock.method(Quotation.db, "transaction", async (callback) => callback({}));
  context.mock.method(Quotation, "findOne", () => ({ session: () => ({ lean: async () => ({ _id: id, leadId: id, __v: 0 }) }) }));
  context.mock.method(Lead, "updateOne", async () => ({ matchedCount: 0 }));
  for (const role of ["Sales Executive", "Team Leader"]) {
    const res = response();
    await controller.updateQuotation({ user: { role, id }, params: { id: String(id) }, body: { expectedVersion: 0, items: [{ materialId: String(id), quantity: 1 }] } }, res);
    assert.equal(res.code, 404);
  }
});
