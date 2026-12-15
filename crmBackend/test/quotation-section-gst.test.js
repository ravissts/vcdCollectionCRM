const { test } = require("node:test");
const assert = require("node:assert/strict");
const { calculateQuotation } = require("../src/services/quotationCalculations");

test("section taxes match two 9 percent components after discount", () => {
  const items = ["AREA", "VOLUME", "FIXED"].map((calculationMethod) => ({ quantity: 1, estimatedRate: 100, gstRate: 18, measurementSnapshot: { calculationMethod } }));
  const result = calculateQuotation(items, 30, 5, { sectionGst: true });
  assert.equal(result.totalGst, 48.6);
  assert.equal(result.totalEstimatedCost, 323.6);
  assert.deepEqual(result.items.map((item) => item.gstAmount), [16.2, 16.2, 16.2]);
  const tiny = calculateQuotation([{ quantity: 1, estimatedRate: 0.06, gstRate: 18, measurementSnapshot: { calculationMethod: "AREA" } }], 0, 0, { sectionGst: true });
  assert.equal(tiny.totalGst, 0.02);
  assert.equal(tiny.totalEstimatedCost, 0.08);
});
