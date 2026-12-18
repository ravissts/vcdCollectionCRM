import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

test("quotation create, edit and review controls are independent and retain role locks", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { quotationActions } = await server.ssrLoadModule("/src/pages/Quotations.jsx");
    assert.deepEqual(quotationActions(null), { create: false, edit: false, review: false });
    for (const role of ["Admin", "Team Leader", "Sales Executive"]) {
      const quote = { canEdit: true };
      assert.deepEqual(quotationActions({ role, addEstimates: true, reviewEstimates: false }, quote), { create: true, edit: true, review: false });
      assert.deepEqual(quotationActions({ role, addEstimates: false, reviewEstimates: true }, quote), { create: false, edit: false, review: role !== "Sales Executive" });
      assert.equal(quotationActions({ role, addEstimates: true }, { canEdit: false }).edit, role === "Admin");
    }
  } finally { await server.close(); }
});
