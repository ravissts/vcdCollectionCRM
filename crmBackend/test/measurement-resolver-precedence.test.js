const { test } = require("node:test");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const { unitNames, unitMeasurementConfiguration: template } = require("../src/services/unitMeasurementConfiguration");
const { resolveMeasurementConfiguration: resolve } = require("../src/services/measurementConfigurationResolver");
const { calculateMeasurement } = require("../src/services/materialMeasurement");
const { calculateQuotation } = require("../src/services/quotationCalculations");
const frontend = import(pathToFileURL(path.resolve(__dirname, "../../crmFrontend/src/components/quotations/calculations.js")).href);

test("explicit fallback supports all 15 units, but is disabled by default", () => {
  const base = template("Nos");
  for (const unit of unitNames) {
    assert.equal(Boolean(resolve(base, unit)), unit === "Nos");
    assert.equal(resolve({ ...base, allowUnitTemplateFallback: true }, unit)?.resultUnit, unit);
  }
  assert.equal(resolve({ ...base, allowUnitTemplateFallback: true }, "Cft"), null);
});

test("overrides and bases take precedence and invalid configurations never fall back", () => {
  const base = { ...template("Nos"), allowUnitTemplateFallback: true, unitConfigurations: { Sheet: { ...template("Sheet"), fields: [{ ...template("Sheet").fields[0], label: "Sheets" }] }, Ltr: template("Ltr") } };
  assert.equal(resolve(base, "Sheet").fields[0].label, "Sheets");
  assert.equal(resolve(base, "Nos").formula, "quantity");
  assert.equal(resolve(base, "Ltr").formula, "volume");
  for (const override of [null, { ...template("Sheet"), isActive: false }, { ...template("Sheet"), formula: "quantity / 2" }, template("Nos")]) {
    assert.equal(resolve({ ...base, unitConfigurations: { Sheet: override } }, "Sheet"), null);
  }
  assert.equal(resolve({ ...base, isActive: false }, "Kg"), null);
  assert.equal(resolve({ ...base, formula: "quantity / 2" }, "Kg"), null);
  assert.equal(resolve({ ...base, resultUnit: "Kg" }, "Box"), null);
  assert.equal(resolve(null, "Sheet"), null);
});

test("Wooden Doors and Plywood retain the quantity multiplier with preview parity", async () => {
  const area = template("Sq.ft");
  const withQuantity = { ...area, fields: [...area.fields, { fieldKey: "quantity", label: "Quantity", unit: "", required: true, min: 0 }], formula: "length * width * quantity" };
  const base = { ...template("Nos"), unitConfigurations: { "Sq\uFF0Eft": withQuantity } };
  const ui = await frontend;
  for (const config of [resolve(base, "Sq.ft"), resolve(withQuantity, "Sq.ft")]) {
    assert.equal(calculateMeasurement(config, { length: 7, width: 3, quantity: 2 }).result, 42);
    const values = { length: 1.25, width: 2.5, quantity: 1.5 };
    const quantity = calculateMeasurement(config, values).result;
    assert.equal(ui.measurementQuantity(config, values), quantity);
    const item = { materialId: "item", quantity, estimatedRate: 37.25, gstRate: 18 };
    assert.equal(ui.calculatePreview([item], 5.25, 1.15).total, calculateQuotation([item], 5.25, 1.15).totalEstimatedCost);
    assert.throws(() => calculateMeasurement(config, { ...values, quantity: -1 }));
    assert.equal(ui.measurementQuantity(config, { ...values, quantity: -1 }), null);
    assert.throws(() => calculateMeasurement(config, { ...values, unexpected: 1 }));
    assert.equal(ui.measurementQuantity(config, { ...values, unexpected: 1 }), null);
  }
});

test("legacy Cft remains available only through its saved volume configuration", () => {
  const config = { isActive: true, measurementType: "VOLUME", fields: ["length", "width", "height", "quantity"].map((fieldKey) => ({ fieldKey, label: fieldKey, required: true, min: 0 })), formula: "length * width * height * quantity", resultUnit: "Cft" };
  assert.equal(calculateMeasurement(resolve(config, "Cft"), { length: 2, width: 3, height: 4, quantity: 2 }).result, 48);
});
