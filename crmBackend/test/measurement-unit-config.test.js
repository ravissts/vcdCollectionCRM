const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const controller = require("../src/controllers/materialCategoryController");
const Subcategory = require("../src/models/MaterialSubcategory");
const Configuration = require("../src/models/MeasurementConfiguration");
function response() { return { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } }; }
test("admin can save unit-specific measurement settings without replacing the subcategory configuration", async (context) => {
  const id = new mongoose.Types.ObjectId();
  const doc = new Configuration({ subcategoryId: id, createdBy: id, measurementType: "QUANTITY", fields: [{ fieldKey: "quantity", label: "Quantity" }], formula: "quantity", resultUnit: "Nos" });
  context.mock.method(Subcategory, "findById", async () => ({ _id: id, status: "Active" }));
  context.mock.method(Configuration, "findOne", async () => doc);
  context.mock.method(doc, "save", async () => doc);
  const req = { user: { id, role: "Admin" }, params: { id }, body: { materialUnit: "Sq.ft", measurementType: "AREA", fields: ["length", "width", "quantity"].map((fieldKey) => ({ fieldKey, label: fieldKey, dataType: "Number", required: true })), formula: "length * width * quantity", resultUnit: "Sq.ft", isActive: true } };
  let res = response(); await controller.saveMeasurementConfiguration(req, res);
  assert.equal(res.code, 200); assert.equal(doc.measurementType, "QUANTITY"); assert.equal(doc.unitConfigurations.get("Sq\uFF0Eft").measurementType, "AREA");
  req.user.role = "Sales Executive"; res = response(); await controller.saveMeasurementConfiguration(req, res); assert.equal(res.code, 403);
});
const { allowedMeasurementUnits, resolveMeasurementConfiguration } = require("../src/services/measurementConfigurationResolver");
test("only supported configured units are available without falling back to another formula", () => {
  const config = { isActive: true, measurementType: "AREA", formula: "length * width", resultUnit: "Sq.ft", fields: [{ fieldKey: "length", label: "Custom length", unit: "ft", min: 1 }, { fieldKey: "width", label: "Custom width", unit: "ft", min: 1 }] };
  assert.deepEqual(allowedMeasurementUnits(config), ["Sq.ft"]);
  assert.equal(resolveMeasurementConfiguration(config, "Sq.ft").fields[0].label, "Custom length");
  assert.equal(resolveMeasurementConfiguration(config, "Kg"), null);
  assert.equal(resolveMeasurementConfiguration(null, "Cft"), null);
});


test("independent subcategory fields and unit overrides preserve their saved formulas", () => {
  const { resolveSubcategoryConfiguration } = require("../src/services/measurementConfigurationResolver");
  const direct = (fieldKey, label, unit) => ({ isActive: true, measurementType: "QUANTITY", formula: fieldKey, resultUnit: unit, fields: [{ fieldKey, label, unit, dataType: "Number", required: true, min: 0 }] });
  const paint = { ...direct("volume", "Volume", "Ltr"), unitConfigurations: { Kg: direct("weight", "Weight", "Kg") } };
  const putty = direct("weight", "Weight", "Kg");
  assert.equal(resolveSubcategoryConfiguration(paint).fields[0].fieldKey, "volume");
  assert.equal(resolveSubcategoryConfiguration(putty).fields[0].fieldKey, "weight");
  assert.equal(resolveMeasurementConfiguration(paint, "Kg").formula, "weight");
  assert.equal(resolveMeasurementConfiguration(paint, "Nos"), null);
  assert.equal(resolveSubcategoryConfiguration({ ...paint, formula: "volume / coverage" }), null);
  assert.equal(resolveSubcategoryConfiguration({ ...paint, isActive: false }), null);
});

test("subcategory configuration is exposed before a material unit is selected", async (context) => {
  const id = new mongoose.Types.ObjectId();
  const doc = { isActive: true, measurementType: "QUANTITY", formula: "weight", resultUnit: "Kg", fields: [{ fieldKey: "weight", label: "Weight", unit: "kg", dataType: "Number", required: true }] };
  context.mock.method(Subcategory, "findById", async () => ({ _id: id, status: "Active" }));
  context.mock.method(Configuration, "findOne", async () => doc);
  const res = response();
  await controller.getMeasurementConfiguration({ params: { id: String(id) }, query: {} }, res);
  assert.equal(res.code, 200);
  assert.equal(res.body.subcategoryResolved.fields[0].label, "Weight");
  assert.equal(res.body.subcategoryResolved.formula, "weight");
  assert.equal(res.body.subcategoryResolved.resultUnit, "Kg");
});
