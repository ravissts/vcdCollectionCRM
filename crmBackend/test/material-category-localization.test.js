const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { startIsolatedMongo } = require("./isolated-mongo");
const MaterialCategory = require("../src/models/MaterialCategory");
const controller = require("../src/controllers/materialCategoryController");
const response = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });

test("category translations preserve canonical English keys and fall back for existing records", { timeout: 35000 }, async () => {
  const stop = await startIsolatedMongo();
  try {
    await MaterialCategory.createIndexes();
    const actor = new mongoose.Types.ObjectId();
    const legacy = await MaterialCategory.create({ categoryName: "Legacy", description: "Existing description", createdBy: actor });
    let res = response();
    await controller.createCategory({ user: { id: actor, role: "Admin" }, body: { categoryName: "Wood", description: "Timber", translations: { categoryName: { zhCN: "木材" }, description: { zhCN: "木料" } } } }, res);
    assert.equal(res.code, 201); const id = res.body.data._id;
    res = response(); await controller.getCategories({ query: {}, headers: { "accept-language": "zh-CN" } }, res);
    assert.equal(res.code, 200);
    const wood = res.body.data.find(item => String(item._id) === String(id));
    const old = res.body.data.find(item => String(item._id) === String(legacy._id));
    assert.equal(wood.categoryName, "Wood"); assert.equal(wood.displayName, "木材"); assert.equal(wood.displayDescription, "木料");
    assert.equal(old.displayName, "Legacy"); assert.equal(old.displayDescription, "Existing description");
    res = response(); await controller.getCategories({ query: {}, headers: { "accept-language": "en" } }, res);
    assert.equal(res.body.data.find(item => String(item._id) === String(id)).displayName, "Wood");
    res = response(); await controller.updateCategory({ user: { id: actor, role: "Admin" }, params: { id }, body: { translations: { categoryName: { zhCN: "木制品" } } } }, res);
    assert.equal(res.code, 200);
    const stored = await MaterialCategory.findById(id).lean();
    assert.equal(stored.categoryName, "Wood"); assert.equal(stored.translations.categoryName.zhCN, "木制品");
    assert.equal(stored.translations.description.zhCN, "木料");
    res = response(); await controller.updateCategory({ user: { id: actor, role: "Admin" }, params: { id }, body: { translations: { categoryName: { zhCN: { $ne: "" } } } } }, res);
    assert.equal(res.code, 400);
  } finally { await stop(); }
});
