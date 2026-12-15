const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Material = require("../src/models/Material");
const Category = require("../src/models/MaterialCategory");
const Subcategory = require("../src/models/MaterialSubcategory");
const controller = require("../src/controllers/materialController");

test("direct calculations convert and save all three methods", async () => {
  const original = [Category.findOne, Subcategory.exists, Material.findById, Material.prototype.save];
  const id = new mongoose.Types.ObjectId();
  const response = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });
  try {
    Category.findOne = async () => ({ _id: id });
    Subcategory.exists = async () => true;
    Material.prototype.save = async function () { return this; };
    const base = { materialName: "Test", materialCategory: "Category", materialSubcategory: "Subcategory", unitOfMeasurement: "Cu.m", purchasePrice: 1 };
    let res = response();
    await controller.createMaterial({ user: { role: "Admin", id }, body: { ...base, calculationMethod: "VOLUME", length: 100, width: 200, height: 300, dimensionUnit: "CM" } }, res);
    assert.equal(res.code, 201);
    const material = res.body.data;
    assert.equal(material.calculatedMeasurement, 6);
    assert.equal(material.measurementResultUnit, "Cu.m");
    Material.findById = async () => material;
    res = response();
    await controller.updateMaterial({ user: { role: "Admin" }, params: { id: String(id) }, body: { calculationMethod: "AREA", length: 24, width: 60, dimensionUnit: "Inches", unitOfMeasurement: "Sq.ft" } }, res);
    assert.equal(res.code, 200); assert.ok(Math.abs(material.calculatedMeasurement - 10) < 1e-10); assert.equal(material.height, undefined);
    res = response();
    await controller.updateMaterial({ user: { role: "Admin" }, params: { id: String(id) }, body: { calculationMethod: "FIXED", quantity: 7, unitOfMeasurement: "Point" } }, res);
    assert.equal(res.code, 200); assert.equal(material.length, undefined); assert.equal(material.dimensionUnit, undefined); assert.equal(material.calculatedMeasurement, 7); assert.equal(material.measurementValues.get("quantity"), 7); assert.equal(material.measurementResultUnit, "Point");
    res = response();
    await controller.createMaterial({ user: { role: "Admin", id }, body: { ...base, calculationMethod: "AREA", length: 0, width: 3, dimensionUnit: "CM" } }, res);
    assert.equal(res.code, 400);
    res = response();
    await controller.updateMaterial({ user: { role: "Admin" }, params: { id: String(id) }, body: { unitOfMeasurement: "Sq.m" } }, res);
    assert.equal(res.code, 400);
  } finally { [Category.findOne, Subcategory.exists, Material.findById, Material.prototype.save] = original; }
});
