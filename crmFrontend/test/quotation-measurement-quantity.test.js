import { test } from "node:test";
import assert from "node:assert/strict";
import { calculateQuotationMeasurement, calculatePreview, calculateItemAmount, materialMeasurementDefaults, updateQuotationMeasurement } from "../src/components/quotations/calculations.js";

test("area and volume calculate per piece and quantity with conversions", () => {
  const row = { calculationMethod: "AREA", dimensionUnit: "CM", unitOfMeasurement: "Sq.m", measurementValues: { length: "100", width: "200", requiredQuantity: "3" } };
  assert.deepEqual(calculateQuotationMeasurement(row), { perPiece: 2, total: 6 });
  assert.equal(calculatePreview([{ materialId: "1", quantity: 6, estimatedRate: 25, gstRate: 0 }], 0, 0).rows[0].amount, 150);
  assert.equal(calculatePreview([{ materialId: "1", quantity: 6, estimatedRate: 30, gstRate: 0 }], 0, 0).rows[0].amount, 180);
  const volume = calculateQuotationMeasurement({ calculationMethod: "VOLUME", dimensionUnit: "Inches", unitOfMeasurement: "Cft", measurementValues: { length: 12, width: 24, height: 36, requiredQuantity: 2 } });
  assert.ok(Math.abs(volume.perPiece - 6) < 1e-10);
  assert.ok(Math.abs(volume.total - 12) < 1e-10);
  assert.equal(calculateQuotationMeasurement({ ...row, measurementValues: { ...row.measurementValues, requiredQuantity: "" } }).total, null);
});

test("fixed units use the entered quantity without a multiplier", () => {
  assert.deepEqual(calculateQuotationMeasurement({ calculationMethod: "FIXED", unitOfMeasurement: "Job", measurementValues: { quantity: "4" } }), { perPiece: 4, total: 4 });
});

test("new selections use material units and editing legacy measurements removes their multiplier", () => {
  const material = { calculationMethod: "AREA", unitOfMeasurement: "Sq.m", dimensionUnit: "CM", length: 999 };
  const row = { ...materialMeasurementDefaults(material), measurementValues: { length: "100", width: "200" } };
  assert.equal(row.dimensionUnit, "CM");
  assert.equal(row.unitOfMeasurement, "Sq.m");
  assert.equal(calculateQuotationMeasurement(row).total, 2);
  assert.deepEqual(materialMeasurementDefaults(material).measurementValues, {});
  const legacy = { ...row, measurementValues: { ...row.measurementValues, requiredQuantity: "3" } };
  assert.equal(calculateQuotationMeasurement(legacy).total, 6);
  const updated = { ...legacy, measurementValues: updateQuotationMeasurement(legacy.measurementValues, "width", "300") };
  assert.equal(calculateQuotationMeasurement(updated).total, 3);
  assert.equal("requiredQuantity" in updated.measurementValues, false);
  assert.equal(calculateQuotationMeasurement({ ...row, calculationMethod: "VOLUME" }).total, null);
  assert.equal(calculateQuotationMeasurement({ ...row, dimensionUnit: "" }).total, null);
});

test("each current row recalculates as inputs, units, quantity, and rate change", () => {
  let row = { calculationMethod: "AREA", dimensionUnit: "Feet", unitOfMeasurement: "Sq.ft", measurementValues: { length: "2", width: "3", requiredQuantity: "4" } };
  let result = calculateQuotationMeasurement(row);
  assert.deepEqual(result, { perPiece: 6, total: 24 });
  assert.equal(calculateItemAmount(result.total, "10"), 240);
  assert.equal(calculateItemAmount(result.total, "12.50"), 300);
  row = { ...row, measurementValues: { ...row.measurementValues, width: "5", requiredQuantity: "2" } };
  assert.deepEqual(calculateQuotationMeasurement(row), { perPiece: 10, total: 20 });
  row = { ...row, dimensionUnit: "Inches", unitOfMeasurement: "Sq.m" };
  assert.ok(Math.abs(calculateQuotationMeasurement(row).total - 0.0129032) < 1e-12);
  row = { calculationMethod: "VOLUME", dimensionUnit: "Feet", unitOfMeasurement: "Cft", measurementValues: { length: "2", width: "3", height: "4", requiredQuantity: "2" } };
  assert.equal(calculateQuotationMeasurement(row).total, 48);
  assert.equal(calculateItemAmount(calculateQuotationMeasurement(row).total, "5"), 240);
  row = { calculationMethod: "FIXED", unitOfMeasurement: "Pcs", measurementValues: { quantity: "7" } };
  assert.equal(calculateItemAmount(calculateQuotationMeasurement(row).total, "5"), 35);
  assert.equal(calculateItemAmount("", "5"), null);
  assert.equal(calculateItemAmount(2, ""), null);
});
