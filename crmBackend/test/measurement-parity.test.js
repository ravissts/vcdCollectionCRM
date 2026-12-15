const { test } = require("node:test");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const { unitNames, unitMeasurementConfiguration } = require("../src/services/unitMeasurementConfiguration");
const { resolveMeasurementConfiguration } = require("../src/services/measurementConfigurationResolver");
const { calculateMeasurement } = require("../src/services/materialMeasurement");
const { calculateQuotation } = require("../src/services/quotationCalculations");
const frontend = import(pathToFileURL(path.resolve(__dirname, "../../crmFrontend/src/components/quotations/calculations.js")).href);
for (const unit of unitNames) {
  test(`${unit} configuration and browser preview agree with backend`, async () => {
    const ui = await frontend;
    const definition = unitMeasurementConfiguration(unit);
    const config = resolveMeasurementConfiguration(definition, unit);
    assert.ok(config, unit);
    const values = Object.fromEntries(config.operands.map((key, index) => [key, index === 0 ? 1.25 : 2.5]));
    const quantity = calculateMeasurement(config, values).result;
    assert.equal(ui.measurementQuantity(config, Object.fromEntries(Object.entries(values).map(([key, value]) => [key, String(value)]))), quantity);
    const item = { materialId: "item", quantity, estimatedRate: 1200, gstRate: 18 };
    const backend = calculateQuotation([item], 5.25, 10);
    const preview = ui.calculatePreview([item], 5.25, 10);
    assert.equal(preview.rows[0].amount, backend.items[0].estimatedAmount);
    assert.equal(preview.rows[0].gst, backend.items[0].gstAmount);
    assert.equal(preview.total, backend.totalEstimatedCost);
  });
}

test("incompatible type, dimension and direct-unit configurations are rejected", () => {
  const area = unitMeasurementConfiguration("Sq.ft");
  assert.equal(resolveMeasurementConfiguration({ ...area, measurementType: "LENGTH" }, "Sq.ft"), null);
  assert.equal(resolveMeasurementConfiguration({ ...area, fields: area.fields.map((field) => ({ ...field, unit: "m" })) }, "Sq.ft"), null);
  const liters = unitMeasurementConfiguration("Ltr");
  assert.equal(resolveMeasurementConfiguration({ ...liters, fields: [{ ...liters.fields[0], unit: "ml" }] }, "Ltr"), null);
  assert.equal(resolveMeasurementConfiguration(unitMeasurementConfiguration("Nos"), "Ltr"), null);
});

test("each saved unit override resolves independently without changing the base configuration", () => {
  const base = unitMeasurementConfiguration("Nos");
  base.unitConfigurations = Object.fromEntries(unitNames.map((unit) => [unit.replace(/\./g, "\uFF0E"), unitMeasurementConfiguration(unit)]));
  for (const unit of unitNames) {
    const resolved = resolveMeasurementConfiguration(base, unit);
    assert.ok(resolved, unit);
    assert.equal(resolved.resultUnit, unit);
    assert.equal(resolved.formula, unitMeasurementConfiguration(unit).formula);
  }
  assert.equal(base.resultUnit, "Nos");
  assert.equal(base.formula, "quantity");
});

test("Wall Panels Sheet resolves the Sheet count override without treating it as Nos", async () => {
  const ui = await frontend;
  const base = unitMeasurementConfiguration("Nos");
  base.unitConfigurations = { Sheet: unitMeasurementConfiguration("Sheet") };
  const config = resolveMeasurementConfiguration(base, "Sheet");
  assert.equal(config.resultUnit, "Sheet");
  assert.equal(config.fields[0].unit, "Sheet");
  const quantity = calculateMeasurement(config, { quantity: 2.5 }).result;
  assert.equal(ui.measurementQuantity(config, { quantity: "2.5" }), quantity);
  const item = { materialId: "walls", quantity, estimatedRate: 100, gstRate: 18 };
  const backend = calculateQuotation([item], 5, 10);
  const preview = ui.calculatePreview([item], 5, 10);
  assert.equal(preview.total, backend.totalEstimatedCost);
  assert.equal(resolveMeasurementConfiguration(unitMeasurementConfiguration("Nos"), "Sheet"), null);
});
