import { test } from "node:test";
import assert from "node:assert/strict";
import { categoriesFromMaterials, subcategoriesFromMaterials, activeMaterialsForSelection } from "../src/components/quotations/categoryOptions.js";
const materials = [
  { materialCategory: "A", materialSubcategory: "One", materialStatus: "Active", materialName: "First" },
  { materialCategory: "A", materialSubcategory: "Two", materialStatus: "Inactive", materialName: "Inactive" },
  { materialCategory: "A", materialSubcategory: "One", materialStatus: "Active", materialName: "Second" },
  { materialCategory: "B", materialSubcategory: "Other", materialStatus: "Active", materialName: "Third" },
];
test("category and subcategory options come from all saved materials", () => {
  assert.deepEqual(categoriesFromMaterials(materials), ["A", "B"]);
  assert.deepEqual(subcategoriesFromMaterials(materials, "A"), ["One", "Two"]);
  assert.deepEqual(subcategoriesFromMaterials(materials, "B"), ["Other"]);
  assert.deepEqual(subcategoriesFromMaterials(materials, "Master only"), []);
});
test("material choices remain active and match both selected fields", () => {
  assert.deepEqual(activeMaterialsForSelection(materials, "A", "One").map((item) => item.materialName), ["First", "Second"]);
  assert.deepEqual(activeMaterialsForSelection(materials, "A", "Two"), []);
  assert.deepEqual(activeMaterialsForSelection(materials, "B", "One"), []);
});
