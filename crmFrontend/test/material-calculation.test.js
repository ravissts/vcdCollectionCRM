import { test } from "node:test";
import assert from "node:assert/strict";
import { calculateDirectMeasurement as calculate } from "../src/components/materials/measurementCalculation.js";

test("area converts dimension units into the selected billing unit", () => {
  for (const [dimensionUnit, size] of [["MM", 1000], ["CM", 100], ["Inches", 100 / 2.54], ["Feet", 1 / 0.3048]]) {
    assert.ok(Math.abs(calculate({ calculationMethod: "AREA", length: size, width: size, dimensionUnit, unitOfMeasurement: "Sq.m" }) - 1) < 1e-12);
  }
  assert.ok(Math.abs(calculate({ calculationMethod: "AREA", length: 12, width: 24, dimensionUnit: "Inches", unitOfMeasurement: "Sq.ft" }) - 2) < 1e-12);
});

test("volume converts to cubic feet and cubic meters", () => {
  assert.ok(Math.abs(calculate({ calculationMethod: "VOLUME", length: 1000, width: 2000, height: 3000, dimensionUnit: "MM", unitOfMeasurement: "Cu.m" }) - 6) < 1e-12);
  assert.ok(Math.abs(calculate({ calculationMethod: "VOLUME", length: 12, width: 24, height: 36, dimensionUnit: "Inches", unitOfMeasurement: "Cft" }) - 6) < 1e-12);
});

test("fixed quantity and incomplete or incompatible inputs", () => {
  assert.equal(calculate({ calculationMethod: "FIXED", quantity: "2.5", unitOfMeasurement: "Job" }), 2.5);
  assert.equal(calculate({ calculationMethod: "FIXED", quantity: "", unitOfMeasurement: "Job" }), null);
  assert.equal(calculate({ calculationMethod: "AREA", length: 2, width: 3, dimensionUnit: "CM", unitOfMeasurement: "Job" }), null);
});
