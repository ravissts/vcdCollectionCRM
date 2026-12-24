const { test } = require("node:test");
const assert = require("node:assert/strict");
const Category = require("../src/models/MaterialCategory");
const Subcategory = require("../src/models/MaterialSubcategory");
const User = require("../src/models/User");
const { categories, seedMaterialCategories } = require("../src/seedMaterialCategories");

test("catalog seed preserves existing records and is repeatable", async () => {
  const originals = [Category.find, Category.create, Subcategory.find, Subcategory.create, User.exists];
  const existing = { _id: "existing", categoryName: "Board & Panel Materials", status: "Inactive", description: "Admin data" };
  const existingSub = { _id: "existing-sub", categoryId: existing._id, subcategoryName: "Plywood", status: "Inactive" };
  const cats = [existing, { _id: "custom", categoryName: "Custom", description: "Keep" }];
  const subs = [existingSub, { categoryId: "custom", subcategoryName: "Custom child" }];
  try {
    User.exists = async () => true;
    Category.find = async () => [...cats];
    Category.create = async (item) => { const record = { ...item, _id: `cat-${cats.length}` }; cats.push(record); return record; };
    Subcategory.find = async (query = {}) => subs.filter((item) => !query.categoryId || item.categoryId === query.categoryId);
    Subcategory.create = async (item) => { subs.push({ ...item }); return item; };
    assert.equal(Object.keys(categories).length, 15);
    assert.equal(Object.values(categories).reduce((sum, names) => sum + names.length, 0), 88);
    assert.deepEqual(await seedMaterialCategories("admin"), { createdCategories: 14, createdSubcategories: 87 });
    assert.deepEqual(await seedMaterialCategories("admin"), { createdCategories: 0, createdSubcategories: 0 });
    assert.deepEqual(existing, { _id: "existing", categoryName: "Board & Panel Materials", status: "Inactive", description: "Admin data" });
    assert.deepEqual(existingSub, { _id: "existing-sub", categoryId: "existing", subcategoryName: "Plywood", status: "Inactive" });
    assert.equal(cats.length, 16);
    assert.equal(subs.length, 89);
    for (const [name, names] of Object.entries(categories)) {
      const category = cats.find((item) => item.categoryName === name);
      for (const subName of names) assert.equal(subs.filter((item) => item.categoryId === category._id && item.subcategoryName === subName).length, 1);
    }
    cats.push({ _id: "collision", categoryName: "flooring materials" });
    await assert.rejects(seedMaterialCategories("admin"), /Conflicting category name: Flooring Materials/);
    assert.equal(subs.length, 89);
  } finally {
    [Category.find, Category.create, Subcategory.find, Subcategory.create, User.exists] = originals;
  }
});
