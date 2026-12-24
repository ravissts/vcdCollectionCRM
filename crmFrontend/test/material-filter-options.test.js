import { test } from "node:test";
import assert from "node:assert/strict";
import { filterCategoryOptions, filterSubcategoryOptions } from "../src/components/materials/filterOptions.js";

test("filters include new and inactive categories and preserve names on existing materials after edits", () => {
  const materials = [
    { materialCategory: "Original", materialSubcategory: "Old child" },
    { materialCategory: "Inactive", materialSubcategory: "Inactive child" },
  ];
  const categories = [
    { _id: "1", categoryName: "Renamed", status: "Active" },
    { _id: "2", categoryName: "Inactive", status: "Inactive" },
    { _id: "3", categoryName: "New", status: "Active" },
  ];
  assert.deepEqual(filterCategoryOptions(categories, materials).map((item) => item.categoryName), ["Inactive", "New", "Original", "Renamed"]);
  assert.equal(filterCategoryOptions(categories, materials)[0].status, "Inactive");
  assert.deepEqual(filterCategoryOptions([], []), []);
});

test("subcategory options follow the selected category and retain historical material names", () => {
  const materials = [
    { materialCategory: "A", materialSubcategory: "Old child" },
    { materialCategory: "A", materialSubcategory: "Inactive child" },
    { materialCategory: "B", materialSubcategory: "Other child" },
  ];
  const apiSubcategories = [
    { subcategoryName: "New child", status: "Active" },
    { subcategoryName: "Inactive child", status: "Inactive" },
  ];
  assert.deepEqual(filterSubcategoryOptions(apiSubcategories, materials, "A"), ["Inactive child", "New child", "Old child"]);
  assert.deepEqual(filterSubcategoryOptions([], materials, "B"), ["Other child"]);
  assert.deepEqual(filterSubcategoryOptions(apiSubcategories, materials, ""), []);
});
