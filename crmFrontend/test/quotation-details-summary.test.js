import { test } from "node:test";
import assert from "node:assert/strict";
import { savedSectionSummary } from "../src/components/quotations/detailsSummary.js";

test("saved section taxes reconcile despite odd-paise item allocations", () => {
  const items = [
    { measurementSnapshot: { sectionGst: true, calculationMethod: "AREA" }, taxableAmount: 0.03, gstAmount: 0.01 },
    { measurementSnapshot: { sectionGst: true, calculationMethod: "VOLUME" }, taxableAmount: 0.03, gstAmount: 0.01 },
    { measurementSnapshot: { sectionGst: true, calculationMethod: "FIXED" }, taxableAmount: 100, gstAmount: 18 },
  ];
  const result = savedSectionSummary(items);
  assert.equal(result.sections.A.subtotal, 0.06);
  assert.equal(result.sections.A.cgst, 0.01);
  assert.equal(result.sections.A.sgst, 0.01);
  assert.equal(result.sections.A.total, 0.08);
  assert.equal(result.sections.B.total, 118);
  assert.equal(result.itemTaxes[0].cgst + result.itemTaxes[1].cgst, 0.01);
  assert.equal(result.itemTaxes[0].sgst + result.itemTaxes[1].sgst, 0.01);
  assert.equal(savedSectionSummary(items.slice(0, 2)).sections.B, undefined);
});

test("legacy and incomplete tax snapshots do not claim a 9 percent split", () => {
  assert.equal(savedSectionSummary([{ gstRate: 5, gstAmount: 5 }]), null);
  assert.equal(savedSectionSummary([{ measurementSnapshot: { sectionGst: true, calculationMethod: "AREA" }, taxableAmount: 1, gstAmount: 0.01 }]), null);
});
