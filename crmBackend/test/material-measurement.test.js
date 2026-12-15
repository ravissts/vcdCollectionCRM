const { test } = require("node:test");
const assert = require("node:assert/strict");
const { calculateMeasurement } = require("../src/services/materialMeasurement");
const definitions = {
  AREA: [["length", "width", "quantity"], { length: 2, width: 3, quantity: 4 }, 24],
  LENGTH: [["length", "quantity"], { length: 2, quantity: 4 }, 8],
  VOLUME: [["length", "width", "height", "quantity"], { length: 2, width: 3, height: 5, quantity: 4 }, 120],
  QUANTITY: [["quantity"], { quantity: 4 }, 4],
};
for (const [type, [keys, values, result]] of Object.entries(definitions)) {
  test(`${type} validates fields and calculates`, () => {
    const config = { isActive: true, measurementType: type, resultUnit: "unit", fields: keys.map((key) => ({ fieldKey: key, label: key, required: true, min: 0, max: 10 })) };
    assert.deepEqual(calculateMeasurement(config, values), { values, result, resultUnit: "unit" });
    assert.throws(() => calculateMeasurement(config, { ...values, [keys[0]]: "2" }), /number/);
    assert.throws(() => calculateMeasurement(config, { ...values, [keys[0]]: 11 }), /range/);
    const missing = { ...values }; delete missing[keys[0]];
    assert.throws(() => calculateMeasurement(config, missing), /required/);
  });
}
test("inactive, missing and custom configurations are rejected safely", () => {
  assert.throws(() => calculateMeasurement(null, {}), /active/);
  assert.throws(() => calculateMeasurement({ isActive: false }, {}), /active/);
  assert.throws(() => calculateMeasurement({ isActive: true, measurementType: "CUSTOM" }, {}), /not supported/);
});

test("create and edit persist calculated values; legacy edit and GET remain compatible", async () => {
  const mongoose = require("mongoose");
  const Material = require("../src/models/Material");
  const Category = require("../src/models/MaterialCategory");
  const Subcategory = require("../src/models/MaterialSubcategory");
  const Configuration = require("../src/models/MeasurementConfiguration");
  const controller = require("../src/controllers/materialController");
  const original = [Category.findOne, Subcategory.findOne, Subcategory.exists, Configuration.findOne, Material.findById, Material.prototype.save];
  const id = new mongoose.Types.ObjectId();
  const configId = new mongoose.Types.ObjectId();
  const config = { _id: configId, isActive: true, measurementType: "AREA", formula: "length * width * quantity", resultUnit: "Sq.ft.", fields: ["length", "width", "quantity"].map((fieldKey) => ({ fieldKey, label: fieldKey, unit: fieldKey === "quantity" ? "" : "ft", required: true, min: 0 })) };
  const response = () => ({ status(code) { this.code = code; return this; }, json(data) { this.body = data; return this; } });
  try {
    Category.findOne = async () => ({ _id: id });
    Subcategory.findOne = async () => ({ _id: id });
    Subcategory.exists = async () => ({ _id: id });
    Configuration.findOne = async () => config;
    Material.prototype.save = async function () { return this; };
    let unitsResponse = response();
    await controller.getMaterialUnits({ user: { role: "Sales Executive" } }, unitsResponse);
    assert.equal(unitsResponse.code, 200); assert.ok(unitsResponse.body.data.includes("Bag"));
    unitsResponse = response();
    await controller.getMaterialUnits({ user: { role: "Other" } }, unitsResponse);
    assert.equal(unitsResponse.code, 403);
    Configuration.findOne = async () => null;
    let plainResponse = response();
    await controller.createMaterial({ user: { role: "Admin", id }, body: { materialName: "Bag material", materialCategory: "Boards", materialSubcategory: "Plywood", unitOfMeasurement: "Bag", purchasePrice: 1 } }, plainResponse);
    assert.equal(plainResponse.code, 201); assert.equal(plainResponse.body.data.unitOfMeasurement, "Bag");
    Configuration.findOne = async () => config;
    let unitOnly = response();
    await controller.createMaterial({ user: { role: "Admin", id }, body: { materialName: "Unit only", materialCategory: "Boards", materialSubcategory: "Plywood", unitOfMeasurement: "Sq.ft", purchasePrice: 10 } }, unitOnly);
    assert.equal(unitOnly.code, 201); assert.equal(unitOnly.body.data.unitOfMeasurement, "Sq.ft"); assert.equal(unitOnly.body.data.measurementValues, undefined);
    const oldMaterial = new Material({ materialName: "Legacy dimensions", materialCategory: "Boards", materialSubcategory: "Plywood", unitOfMeasurement: "Sq.ft", purchasePrice: 1, measurementValues: { length: 2, width: 3 }, measurementConfiguration: configId, createdBy: id });
    Material.findById = async () => oldMaterial;
    unitOnly = response();
    await controller.updateMaterial({ user: { role: "Admin" }, params: { id: String(id) }, body: { unitOfMeasurement: "Kg" } }, unitOnly);
    assert.equal(unitOnly.code, 200); assert.equal(oldMaterial.unitOfMeasurement, "Kg"); assert.equal(oldMaterial.measurementConfiguration, undefined); assert.equal(oldMaterial.measurementValues.get("length"), 2);
    const input = { materialName: "Board", materialCategory: "Boards", materialSubcategory: "Plywood", unitOfMeasurement: "Sq.ft", purchasePrice: 1, sellingPrice: 2, measurementValues: { length: 2, width: 3, quantity: 4 } };
    let res = response();
    await controller.createMaterial({ user: { role: "Admin", id }, body: input }, res);
    assert.equal(res.code, 201);
    const material = res.body.data;
    assert.equal(material.calculatedMeasurement, 24);
    assert.equal(material.measurementValues.get("width"), 3);
    assert.equal(String(material.measurementConfiguration), String(configId));
    Material.findById = async () => material;
    res = response();
    await controller.updateMaterial({ user: { role: "Admin" }, params: { id: String(id) }, body: { unitOfMeasurement: "Bag" } }, res);
    assert.equal(res.code, 200); assert.equal(material.unitOfMeasurement, "Bag"); assert.equal(material.measurementConfiguration, undefined);
    material.unitOfMeasurement = "Sq.ft";
    res = response();
    await controller.updateMaterial({ user: { role: "Admin" }, params: { id: String(id) }, body: { measurementValues: { length: 2, width: 5, quantity: 3 } } }, res);
    assert.equal(res.code, 200);
    assert.equal(res.body.data.calculatedMeasurement, 30);
    assert.deepEqual(res.body.data.toJSON().measurementValues, { length: 2, width: 5, quantity: 3 });
    const legacy = new Material({ materialName: "Old", materialCategory: "Old category", unitOfMeasurement: "Nos", purchasePrice: 1, sellingPrice: 1, createdBy: id });
    Material.findById = async () => legacy;
    res = response();
    await controller.getMaterialById({ user: { role: "Admin" }, params: { id: String(id) } }, res);
    assert.equal(res.code, 200);
    res = response();
    await controller.updateMaterial({ user: { role: "Admin" }, params: { id: String(id) }, body: { materialName: "Edited" } }, res);
    assert.equal(res.code, 200);
    assert.equal(legacy.materialName, "Edited");
  } finally {
    [Category.findOne, Subcategory.findOne, Subcategory.exists, Configuration.findOne, Material.findById, Material.prototype.save] = original;
  }
});
