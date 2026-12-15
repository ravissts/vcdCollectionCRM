import { test } from "node:test";
import assert from "node:assert/strict";
import { calculatePreview } from "../src/components/quotations/calculations.js";

test("section tax uses discounted section subtotals and includes charges once", () => {
  const rows = [
    { materialId: "a", calculationMethod: "AREA", quantity: 1, estimatedRate: 100 },
    { materialId: "b", calculationMethod: "VOLUME", quantity: 1, estimatedRate: 100 },
    { materialId: "c", calculationMethod: "FIXED", quantity: 1, estimatedRate: 100 },
  ];
  const result = calculatePreview(rows, 30, 5, { sectionGst: true });
  assert.deepEqual(result.sections.A, { subtotal: 180, cgst: 16.2, sgst: 16.2, total: 212.4 });
  assert.deepEqual(result.sections.B, { subtotal: 90, cgst: 8.1, sgst: 8.1, total: 106.2 });
  assert.equal(result.total, 323.6);
  assert.equal(result.rows.reduce((sum, row) => sum + row.gst, 0).toFixed(2), "48.60");
});

test("section rounding handles small amounts and empty sections", () => {
  const result = calculatePreview([{ materialId: "a", calculationMethod: "AREA", quantity: 1, estimatedRate: 0.06 }], 0, 0, { sectionGst: true });
  assert.equal(result.sections.A.cgst, 0.01);
  assert.equal(result.sections.A.sgst, 0.01);
  assert.equal(result.total, 0.08);
  assert.deepEqual(result.sections.B, { subtotal: 0, cgst: 0, sgst: 0, total: 0 });
});
