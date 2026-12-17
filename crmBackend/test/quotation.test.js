const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { calculateQuotation, calculateMaterialRate } = require("../src/services/quotationCalculations");
const controller = require("../src/controllers/quotationController");
const Lead = require("../src/models/Lead");
const Material = require("../src/models/Material");
const Quotation = require("../src/models/Quotation");
const Category = require("../src/models/MaterialCategory");
const Subcategory = require("../src/models/MaterialSubcategory");
const Configuration = require("../src/models/MeasurementConfiguration");
function mockConfiguration(context, config = { isActive: true, measurementType: "QUANTITY", fields: [{ fieldKey: "quantity", label: "Quantity", required: true, min: 0 }], formula: "quantity", resultUnit: "Nos" }) {
  const id = new mongoose.Types.ObjectId();
  context.mock.method(Material, "updateOne", async () => ({ matchedCount: 1 }));
  const query = (value) => ({ lean: async () => value, session() { return this; } });
  context.mock.method(Category, "findOne", () => query({ _id: id }));
  context.mock.method(Subcategory, "findOne", () => query({ _id: id }));
  context.mock.method(Configuration, "findOne", () => query(config));
}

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
  await controller.createQuotation({ user: { role: "Other" }, body: {} }, res);
  assert.equal(res.code, 403);
  res = response();
  await controller.createQuotation({ user: { role: "Sales Executive" }, body: { leadId: id, items: [{ materialId: id, quantity: 1, gstRate: 0 }] } }, res);
  assert.equal(res.code, 400);
});

test("uses assigned lead and active material snapshots when creating", async (context) => {
  context.mock.method(require("../src/services/notificationEvents"), "ensureNotificationIndexes", async () => {});
  mockConfiguration(context);
  const notificationCalls = [];
  context.mock.method(require("../src/services/notificationEvents"), "notifyAdminsInTransaction", async (events) => notificationCalls.push(...events));
  const leadId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const materialId = new mongoose.Types.ObjectId();
  let role;
  context.mock.method(Quotation.db, "transaction", async (callback) => callback({}));
  context.mock.method(Lead, "findOneAndUpdate", (filter) => ({ lean: async () => {
    if (role === "Admin") assert.equal(Object.hasOwn(filter, "assignedSalesPerson"), false);
    else assert.equal(String(filter.assignedSalesPerson), String(userId));
    return { _id: leadId, customerName: "Customer", requirementDescription: "Kitchen", requirements: { areaSqFt: 50 } };
  } }));
  context.mock.method(Material, "find", (filter) => ({ lean: async () => {
    assert.equal(filter.materialStatus, "Active");
    return [{ _id: materialId, materialName: "Board", materialCategory: "Boards", materialSubcategory: "Board", unitOfMeasurement: "Nos", purchasePrice: 1000, profitMarkup: 20, sellingPrice: 9999, gstRate: 18 }];
  } }));
  let saved;
  context.mock.method(Quotation.prototype, "save", async function () { saved = this; return this; });
  for (role of ["Admin", "Team Leader", "Sales Executive"]) {
    const res = response();
    await controller.createQuotation({ user: { id: userId, role }, body: { leadId: String(leadId), items: [{ materialId: String(materialId), quantity: 999, estimatedRate: 1, measurementValues: { quantity: 2 } }], discountAmount: 1 } }, res);
    assert.equal(res.code, 201, role);
    assert.equal(saved.approvalStatus, "Pending");
  }
  assert.equal(saved.items[0].quantity, 2);
  assert.equal(saved.items[0].measurementValues.get("quantity"), 2);
  assert.equal(saved.items[0].estimatedRate, 1200);
  assert.equal(saved.items[0].gstRate, 18);
  assert.equal(saved.totalEstimatedCost, 2830.82);
  assert.equal(saved.requirement, "Kitchen");
  assert.equal(saved.estimatedArea, 50);
  assert.equal(notificationCalls.length, 3);
  assert.ok(notificationCalls.every((event) => event.title === "Quotation Submitted" && event.eventKey === `quotation-submitted:${event.recordId}`));
});

test("limits list and detail to directly assigned lead IDs", async (context) => {
  const leadId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const quotationId = new mongoose.Types.ObjectId();
  context.mock.method(Quotation, "aggregate", (pipeline) => {
    assert.equal(String(pipeline.find((stage) => stage.$match?.["assignedLead.assignedSalesPerson"]).$match["assignedLead.assignedSalesPerson"]), String(userId));
    return { readConcern: async (level) => { assert.equal(level, "snapshot"); return []; } };
  });
  context.mock.method(Quotation, "findOne", (filter) => {
    assert.equal(Object.hasOwn(filter, "approvalStatus"), false);
    assert.deepEqual(filter.isDeleted, { $ne: true });
    assert.equal(String(filter.createdBy), String(userId));
    return { populate() { return this; }, lean: async () => null };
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
  context.mock.method(require("../src/services/notificationEvents"), "ensureNotificationIndexes", async () => {});
  mockConfiguration(context);
  const id = new mongoose.Types.ObjectId();
  context.mock.method(Quotation.db, "transaction", async (callback) => callback({}));
  context.mock.method(Lead, "findOneAndUpdate", () => ({ lean: async () => null }));
  context.mock.method(Material, "find", () => ({ lean: async () => [{ _id: id, materialSubcategory: "X", unitOfMeasurement: "Nos", purchasePrice: 5, gstRate: 0 }] }));
  for (const role of ["Sales Executive", "Team Leader"]) {
    const res = response();
    await controller.createQuotation({ user: { role, id }, body: { leadId: String(id), items: [{ materialId: String(id), quantity: 1, measurementValues: { quantity: 1 } }] } }, res);
    assert.equal(res.code, 404);
  }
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
  mockConfiguration(context);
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
    _id: addedMaterialId, materialName: "New material", materialCategory: "New category", materialSubcategory: "New", unitOfMeasurement: "Nos", purchasePrice: 4, profitMarkup: 25, sellingPrice: 100, gstRate: 5,
  }) }) }));
  context.mock.method(Quotation, "findOneAndUpdate", async (filter, update) => {
    captured = { filter, update };
    return { ...current, ...update.$set };
  });

  const body = { expectedVersion: 2, items: [{ itemId: String(firstItemId), quantity: 3, estimatedRate: 12 }, { materialId: String(addedMaterialId), quantity: 2, measurementValues: { quantity: 2 } }], discountAmount: 0, additionalCharges: 0 };
  for (const role of ["Sales Executive", "Team Leader", "Admin"]) {
    const res = response();
    await controller.updateQuotation({ user: { role, id: userId }, params: { id: String(quotationId) }, body }, res);
    assert.equal(res.code, 200, role);
    assert.equal(String(captured.filter._id), String(quotationId));
    assert.equal(res.body.data.quotationId, "QT-00001");
    assert.deepEqual(captured.update.$set.items.map((item) => item.materialName), ["Saved name", "New material"]);
    assert.deepEqual(captured.update.$set.items[0].specifications, { Grade: "A" });
    assert.equal(captured.update.$set.items[0].quantity, 3);
    assert.equal(captured.update.$set.items[0].estimatedRate, 10);
    assert.equal(captured.update.$set.items[1].estimatedRate, 5);
    assert.equal(captured.update.$set.totalEstimatedCost, 45.9);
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


test("material markup uses exact decimal rounding and rejects invalid inputs", () => {
  assert.equal(calculateMaterialRate(1000, 20), 1200);
  assert.equal(calculateMaterialRate(1.005, 0), 1.01);
  assert.equal(calculateMaterialRate(100, undefined), 100);
  for (const [price, markup] of [[-1, 0], [1, -1], [Infinity, 0], [1, NaN]]) assert.throws(() => calculateMaterialRate(price, markup), { status: 400 });
  const result = calculateQuotation([{ quantity: 1.5, estimatedRate: 1200, gstRate: 18 }, { quantity: 2, estimatedRate: 5, gstRate: 5 }], 10, 7);
  assert.equal(result.subtotal, 1810);
  assert.equal(result.totalEstimatedCost, 2129.71);
});


test("measurement snapshots validate area and remain authoritative when editing", async (context) => {
  const id = new mongoose.Types.ObjectId();
  const fields = ["length", "width", "quantity"].map((fieldKey) => ({ fieldKey, label: fieldKey, required: true, min: 0, max: 10 }));
  const snapshot = { isActive: true, measurementType: "AREA", fields, formula: "length * width * quantity", resultUnit: "Sq.ft" };
  let captured;
  context.mock.method(Quotation.db, "transaction", async (callback) => callback({}));
  context.mock.method(Quotation, "findOne", () => ({ session: () => ({ lean: async () => ({ _id: id, leadId: id, __v: 0, approvalStatus: "Pending", discountAmount: 0, additionalCharges: 0, items: [{ _id: id, materialId: id, measurementSnapshot: snapshot, measurementValues: { length: 2, width: 3, quantity: 1 }, quantity: 6, estimatedRate: 1200, gstRate: 18 }] }) }) }));
  context.mock.method(Quotation, "findOneAndUpdate", async (filter, update) => { captured = update.$set; return captured; });
  const req = { user: { role: "Admin", id }, params: { id: String(id) }, body: { expectedVersion: 0, items: [{ itemId: String(id), quantity: 999, estimatedRate: 1, measurementValues: { length: 2.5, width: 3, quantity: 2 } }] } };
  let res = response(); await controller.updateQuotation(req, res);
  assert.equal(res.code, 200); assert.equal(captured.items[0].quantity, 15); assert.equal(captured.items[0].estimatedRate, 1200); assert.equal(captured.items[0].gstAmount, 3240);
  req.body.items[0].measurementValues.length = 11; res = response(); await controller.updateQuotation(req, res); assert.equal(res.code, 400);
});

test("new items use the matching material unit configuration and reject mismatches", async (context) => {
  context.mock.method(require("../src/services/notificationEvents"), "ensureNotificationIndexes", async () => {});
  context.mock.method(require("../src/services/notificationEvents"), "notifyAdminsInTransaction", async () => {});
  const id = new mongoose.Types.ObjectId();
  const area = { isActive: true, measurementType: "AREA", formula: "length * width * quantity", resultUnit: "Sq.ft.", fields: ["length", "width", "quantity"].map((fieldKey) => ({ fieldKey, label: fieldKey, unit: fieldKey === "quantity" ? "" : "ft", required: true, min: 0 })) };
  const length = { isActive: true, measurementType: "LENGTH", formula: "length * quantity", resultUnit: "Running ft.", fields: ["length", "quantity"].map((fieldKey) => ({ fieldKey, label: fieldKey, unit: fieldKey === "quantity" ? "" : "ft", required: true, min: 0 })) };
  const volume = { isActive: true, measurementType: "VOLUME", formula: "length * width * height * quantity", resultUnit: "Cubic ft.", fields: ["length", "width", "height", "quantity"].map((fieldKey) => ({ fieldKey, label: fieldKey, unit: fieldKey === "quantity" ? "" : "ft", required: true, min: 0 })) };
  const direct = (unit) => ({ isActive: true, measurementType: "QUANTITY", formula: "quantity", resultUnit: unit, fields: [{ fieldKey: "quantity", label: "Quantity", required: true, min: 0 }] });
  const base = { ...direct("Nos."), unitConfigurations: { "Sq\uFF0Eft": area, Rft: length, Cft: volume, Kg: direct("Kg"), Ltr: direct("Ltr") } };
  let unit = "Nos", saved;
  const query = (value) => ({ lean: async () => value });
  context.mock.method(Category, "findOne", () => query({ _id: id }));
  context.mock.method(Subcategory, "findOne", () => query({ _id: id }));
  context.mock.method(Configuration, "findOne", () => query(base));
  context.mock.method(Material, "find", () => query([{ _id: id, materialName: "Material", materialCategory: "A", materialSubcategory: "B", unitOfMeasurement: unit, measurementConfiguration: new mongoose.Types.ObjectId(), purchasePrice: 10, gstRate: 18 }]));
  context.mock.method(Quotation.db, "transaction", async (callback) => callback({}));
  context.mock.method(Material, "updateOne", async () => ({ matchedCount: 1 }));
  context.mock.method(Lead, "findOneAndUpdate", () => query({ _id: id, customerName: "Customer" }));
  context.mock.method(Quotation.prototype, "save", async function () { saved = this; });
  for (const [selected, values, expected] of [["Sq.ft", { length: 2, width: 3, quantity: 1 }, 6], ["Rft", { length: 4, quantity: 1 }, 4], ["Cft", { length: 2, width: 3, height: 4, quantity: 1 }, 24], ["Kg", { quantity: 5 }, 5], ["Ltr", { quantity: 2 }, 2], ["Nos", { quantity: 3 }, 3]]) {
    unit = selected; const res = response();
    await controller.createQuotation({ user: { role: "Admin", id }, body: { leadId: String(id), items: [{ materialId: String(id), measurementValues: values }] } }, res);
    assert.equal(res.code, 201, unit); assert.equal(saved.items[0].quantity, expected); assert.equal(saved.items[0].unitOfMeasurement, unit);
  }
  unit = "Unsupported"; const res = response();
  await controller.createQuotation({ user: { role: "Admin", id }, body: { leadId: String(id), items: [{ materialId: String(id), measurementValues: { quantity: 1 } }] } }, res);
  assert.equal(res.code, 400); assert.match(res.body.message, /unit Unsupported/);
});

test("versioned unit measurement snapshots remain authoritative on quotation edits", async (context) => {
  const { unitMeasurementConfiguration } = require("../src/services/unitMeasurementConfiguration");
  const id = new mongoose.Types.ObjectId();
  const snapshot = unitMeasurementConfiguration("Sq.m");
  let captured;
  context.mock.method(Quotation.db, "transaction", async (callback) => callback({}));
  context.mock.method(Quotation, "findOne", () => ({ session: () => ({ lean: async () => ({ _id: id, leadId: id, __v: 0, approvalStatus: "Pending", discountAmount: 0, additionalCharges: 0, items: [{ _id: id, materialId: id, unitOfMeasurement: "Sq.m", measurementSnapshot: snapshot, measurementValues: { length: 2, width: 3 }, quantity: 6, estimatedRate: 10, gstRate: 18 }] }) }) }));
  context.mock.method(Quotation, "findOneAndUpdate", async (filter, update) => { captured = update.$set; return captured; });
  const res = response();
  await controller.updateQuotation({ user: { role: "Admin", id }, params: { id: String(id) }, body: { expectedVersion: 0, items: [{ itemId: String(id), quantity: 999, measurementValues: { length: 2.5, width: 3 } }] } }, res);
  assert.equal(res.code, 200); assert.equal(captured.items[0].quantity, 7.5); assert.equal(captured.items[0].estimatedRate, 10); assert.equal(captured.items[0].measurementSnapshot.resultUnit, "Sq.m");
});


test("rejection validates roles, reason, and stores it with recipient notifications", async (context) => {
  const Notification = require("../src/models/Notification");
  const User = require("../src/models/User");
  const id = new mongoose.Types.ObjectId(); const actor = new mongoose.Types.ObjectId(); const submitter = new mongoose.Types.ObjectId();
  let res = response();
  await controller.rejectQuotation({ user: { role: "Sales Executive", id: submitter }, params: { id: String(id) }, body: { expectedVersion: 0, reason: "Reason" } }, res);
  assert.equal(res.code, 403);
  res = response(); await controller.rejectQuotation({ user: { role: "Admin", id: actor }, params: { id: String(id) }, body: { expectedVersion: 0, reason: " " } }, res); assert.equal(res.code, 400);
  context.mock.method(Notification, "init", async () => {});
  context.mock.method(Notification, "bulkWrite", async (ops, options) => { assert.equal(ops.length, 2); assert.ok(options.session); assert.ok(ops.every((op) => op.updateOne.update.$setOnInsert.message.includes("Missing detail"))); });
  context.mock.method(User, "find", () => ({ select() { return this; }, session() { return this; }, lean: async () => [{ _id: actor }, { _id: submitter }] }));
  context.mock.method(Quotation.db, "transaction", async (callback) => callback({}));
  context.mock.method(Quotation, "findOne", () => ({ session() { return this; }, lean: async () => ({ _id: id, createdBy: submitter, quotationId: "QT-1", approvalStatus: "Pending", __v: 0 }) }));
  context.mock.method(Quotation, "findOneAndUpdate", async (filter, update) => { assert.equal(filter.approvalStatus, "Pending"); assert.equal(update.$set.rejectionReason, "Missing detail"); return { _id: id, ...update.$set }; });
  res = response(); await controller.rejectQuotation({ user: { role: "Admin", id: actor }, params: { id: String(id) }, body: { expectedVersion: 0, reason: " Missing detail " } }, res);
  assert.equal(res.code, 200); assert.equal(res.body.data.approvalStatus, "Rejected");
});


test("quotation approval emits an approval event within the transaction", async (context) => {
  context.mock.method(require("../src/services/notificationEvents"), "ensureNotificationIndexes", async () => {});
  const User = require("../src/models/User");
  const notificationEvents = require("../src/services/notificationEvents");
  const id = new mongoose.Types.ObjectId(); const actor = new mongoose.Types.ObjectId(); const submitter = new mongoose.Types.ObjectId(); const emitted = []; const executiveEvents = [];
  context.mock.method(Quotation.db, "transaction", async (callback) => callback({}));
  context.mock.method(Quotation, "findOne", () => ({ session() { return this; }, lean: async () => ({ _id: id, quotationId: "QT-1", createdBy: submitter, approvalStatus: "Pending", __v: 0 }) }));
  context.mock.method(User, "findOne", () => ({ select() { return this; }, session() { return this; }, lean: async () => ({ _id: actor, name: "Admin" }) }));
  context.mock.method(Quotation, "findOneAndUpdate", async () => ({ _id: id, approvalStatus: "Approved" }));
  context.mock.method(notificationEvents, "notifyAdminsInTransaction", async (data) => emitted.push(...data));
  context.mock.method(notificationEvents, "notifySalesExecutiveInTransaction", async (data, recipient) => executiveEvents.push({ data, recipient }));
  const res = response(); await controller.approveQuotation({ user: { role: "Admin", id: actor }, params: { id: String(id) }, body: { expectedVersion: 0 } }, res);
  assert.equal(res.code, 200); assert.equal(emitted[0].title, "Quotation Approved"); assert.equal(emitted[0].eventKey, `quotation-approved:${id}:0`); assert.equal(String(executiveEvents[0].recipient), String(submitter)); assert.equal(executiveEvents[0].data[0].eventKey, emitted[0].eventKey);
});
