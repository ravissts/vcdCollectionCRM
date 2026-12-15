import { test } from "node:test";
import assert from "node:assert/strict";
import { reconcileAllowedUnits } from "../src/components/materials/unitOptions.js";

test("subcategory options retain a compatible selection and clear an incompatible selection", () => {
  assert.deepEqual(reconcileAllowedUnits(["Ltr", "Nos"], "Ltr"), { options: ["Ltr", "Nos"], selected: "Ltr" });
  assert.deepEqual(reconcileAllowedUnits(["Nos", "Sheet"], "Ltr"), { options: ["Nos", "Sheet"], selected: "" });
  assert.deepEqual(reconcileAllowedUnits([], "Nos"), { options: [], selected: "" });
});

test("options do not invent units or repeat API values", () => {
  assert.deepEqual(reconcileAllowedUnits(["Sq.ft", "Sq.ft", null, ""], "Sq.ft"), { options: ["Sq.ft"], selected: "Sq.ft" });
});
