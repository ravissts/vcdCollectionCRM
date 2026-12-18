const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const controller = require("../src/controllers/quotationController");
const Quotation = require("../src/models/Quotation");
const { generateQuotationPdf } = require("../src/services/quotationPdf");
const PDFDocument = require("pdfkit");
const Lead = require("../src/models/Lead");
const User = require("../src/models/User");

function response() {
  return { headers: {}, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; }, set(name, value) { this.headers[name] = value; return this; }, send(body) { this.body = body; return this; } };
}
const id = new mongoose.Types.ObjectId();
const sample = { approvalStatus: "Approved", customerName: "Customer", projectType: "Kitchen", items: [{ materialName: "Board", unitOfMeasurement: "Sheet", quantity: 1.5, estimatedRate: 1200, estimatedAmount: 1800, gstRate: 18, gstAmount: 324 }], subtotal: 1800, discountAmount: 0, totalGst: 324, additionalCharges: 0, totalEstimatedCost: 2124 };

test("PDF generation produces a document from quotation snapshots", async () => {
  const pdf = await generateQuotationPdf(sample);
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  assert.ok(pdf.length > 1000);
});

test("Chinese PDF translates labels and keeps customer data and saved totals", async (context) => {
  const original = PDFDocument.prototype.text;
  const calls = [];
  context.mock.method(PDFDocument.prototype, "text", function (...args) { calls.push(String(args[0])); return original.apply(this, args); });
  const item = { ...sample.items[0], materialName: "Custom material", taxableAmount: 1800, measurementSnapshot: { calculationMethod: "FIXED", sectionGst: true } };
  const pdf = await generateQuotationPdf({ ...sample, customerName: "Customer Original", items: [item] }, "zh-CN");
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  for (const text of ["报价单", "客户姓名", "Customer Original", "Custom material", "中央商品及服务税（9%）", "预计总费用"]) assert.ok(calls.includes(text), text);
  assert.ok(calls.some(value => value.includes("2,124.00")));
});

test("PDF uses the existing logo and linked customer and representative details", async (context) => {
  const leadId = new mongoose.Types.ObjectId();
  const creatorId = new mongoose.Types.ObjectId();
  const salespersonId = new mongoose.Types.ObjectId();
  context.mock.method(Lead, "findById", (value) => ({ select: () => ({ lean: async () => {
    assert.equal(String(value), String(leadId));
    return { leadNumber: "LD-123", mobileNumber: "9999999999", emailAddress: "client@example.com", requirements: { siteLocation: "Client location" }, assignedSalesPerson: salespersonId };
  } }) }));
  context.mock.method(User, "findById", (value) => ({ select: () => ({ lean: async () => ({ name: String(value) === String(creatorId) ? "Creator Name" : "Sales Name" }) }) }));
  const originalText = PDFDocument.prototype.text;
  const originalImage = PDFDocument.prototype.image;
  const calls = [];
  const images = [];
  context.mock.method(PDFDocument.prototype, "text", function (...args) { calls.push(String(args[0])); return originalText.apply(this, args); });
  context.mock.method(PDFDocument.prototype, "image", function (...args) { images.push(String(args[0])); return originalImage.apply(this, args); });
  await generateQuotationPdf({ ...sample, quotationId: "QT-10", leadId, createdBy: creatorId });
  assert.ok(images.some((value) => value.endsWith("italian-bagga-transparent.png")));
  for (const expected of ["VCD Collections Showroom", "LD-123", "9999999999", "client@example.com", "Client location", "Creator Name", "Sales Name", "QT-10"]) assert.ok(calls.includes(expected), expected);
  assert.ok(calls.some((value) => value.includes("info@vcdcollections.com")));
});

test("PDF shows saved sections and reconciled taxes without inventing contact fields", async (context) => {
  const original = PDFDocument.prototype.text;
  const calls = [];
  context.mock.method(PDFDocument.prototype, "text", function (...args) { calls.push(String(args[0])); return original.apply(this, args); });
  const sectionItem = (method, name, taxableAmount, gstAmount) => ({ materialName: name, materialCategory: "Category", unitOfMeasurement: method === "FIXED" ? "Pcs" : "Sq.m", quantity: 2, estimatedRate: 10, estimatedAmount: 20, taxableAmount, gstAmount, gstRate: 18, measurementValues: { length: 100, width: 200 }, measurementSnapshot: { sectionGst: true, calculationMethod: method, dimensionUnit: "CM" } });
  const pdf = await generateQuotationPdf({ ...sample, items: [sectionItem("AREA", "Board", 15, 2.7), sectionItem("FIXED", "Handles", 20, 3.6)] });
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  assert.ok(calls.some((value) => value.includes("SECTION A")));
  assert.ok(calls.some((value) => value.includes("SECTION B")));
  assert.equal(calls.filter((value) => value === "CGST (9%)").length, 2);
  assert.equal(calls.filter((value) => value === "SGST (9%)").length, 2);
  assert.ok(calls.includes("L: 100 CM"));
  assert.ok(calls.includes("Total Estimated Cost"));
  assert.ok(!calls.includes("Bill No."));
  assert.ok(!calls.includes("Address"));
});

test("PDF hides empty sections and preserves legacy tax and multi-page content", async (context) => {
  const original = PDFDocument.prototype.text;
  const calls = [];
  context.mock.method(PDFDocument.prototype, "text", function (...args) { calls.push(String(args[0])); return original.apply(this, args); });
  const item = { materialName: "LongName".repeat(70), materialCategory: "Category", unitOfMeasurement: "Pcs", quantity: 1, estimatedRate: 10, estimatedAmount: 10, taxableAmount: 10, gstAmount: 0.5, gstRate: 5, measurementSnapshot: { measurementType: "QUANTITY" } };
  await generateQuotationPdf({ ...sample, items: Array.from({ length: 25 }, () => item) });
  assert.ok(!calls.some((value) => value.includes("SECTION A")));
  assert.ok(calls.some((value) => value.includes("SECTION B")));
  assert.ok(calls.some((value) => value.includes("continued")));
  assert.ok(calls.includes("Saved GST"));
  assert.ok(!calls.includes("CGST (9%)"));
});

test("PDF download enforces role, approval, and deleted-record access", async (context) => {
  let current = sample;
  context.mock.method(Quotation, "findOne", (filter) => {
    assert.deepEqual(filter.isDeleted, { $ne: true });
    return { lean: async () => current };
  });
  let res = response();
  await controller.downloadQuotationPdf({ user: { role: "Other", id }, params: { id: String(id) } }, res);
  assert.equal(res.code, 403);
  res = response();
  current = { ...sample, approvalStatus: "Pending" };
  await controller.downloadQuotationPdf({ user: { role: "Admin", id }, params: { id: String(id) } }, res);
  assert.equal(res.code, 400);
  res = response(); current = null;
  await controller.downloadQuotationPdf({ user: { role: "Admin", id }, params: { id: String(id) } }, res);
  assert.equal(res.code, 404);
  res = response(); current = sample;
  await controller.downloadQuotationPdf({ user: { role: "Admin", id }, params: { id: String(id) } }, res);
  assert.equal(res.headers["Content-Type"], "application/pdf");
  assert.equal(res.body.subarray(0, 5).toString(), "%PDF-");
});

test("Non-admin PDF access requires current lead assignment and approval", async (context) => {
  let records = [];
  context.mock.method(Quotation, "aggregate", (pipeline) => {
    const match = pipeline.find((stage) => stage.$match?.["assignedLead.assignedSalesPerson"]);
    assert.equal(String(match.$match["assignedLead.assignedSalesPerson"]), String(id));
    return { readConcern: async () => records };
  });
  for (const role of ["Team Leader", "Sales Executive"]) {
    records = [];
    let res = response();
    await controller.downloadQuotationPdf({ user: { role, id }, params: { id: String(id) } }, res);
    assert.equal(res.code, 404);
    records = [{ ...sample, approvalStatus: "Pending" }]; res = response();
    await controller.downloadQuotationPdf({ user: { role, id }, params: { id: String(id) } }, res);
    assert.equal(res.code, 400);
    records = [sample]; res = response();
    await controller.downloadQuotationPdf({ user: { role, id }, params: { id: String(id) } }, res);
    assert.equal(res.headers["Content-Type"], "application/pdf");
  }
});
