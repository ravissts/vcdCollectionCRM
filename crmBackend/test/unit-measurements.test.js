const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { unitNames, unitMeasurementConfiguration } = require("../src/services/unitMeasurementConfiguration");
const { calculateMeasurement } = require("../src/services/materialMeasurement");
const { resolveMeasurementConfiguration } = require("../src/services/measurementConfigurationResolver");
const Material = require("../src/models/Material");
const controller = require("../src/controllers/materialController");
const expected = { "Sq.ft": [{ length: 2, width: 3 }, 6], "Sq.m": [{ length: 2, width: 3 }, 6], Rft: [{ length: 2 }, 2], Kg: [{ weight: 2.5 }, 2.5], Gm: [{ weight: 2.5 }, 2.5], Ltr: [{ volume: 2.5 }, 2.5], Nos: [{ quantity: 2 }, 2], Set: [{ quantity: 2 }, 2], Pcs: [{ quantity: 2 }, 2], Bag: [{ quantity: 2 }, 2], Box: [{ quantity: 2 }, 2], Roll: [{ quantity: 2 }, 2], Sheet: [{ quantity: 2 }, 2], Bundle: [{ quantity: 2 }, 2], Pair: [{ quantity: 2 }, 2] };
for (const [unit, [values, result]] of Object.entries(expected)) {
  test(`${unit} uses its predefined fields and result unit`, () => {
    const config = unitMeasurementConfiguration(unit);
    assert.deepEqual(calculateMeasurement(config, values), { values, result, resultUnit: unit });
    assert.throws(() => calculateMeasurement(config, {}));
    assert.throws(() => calculateMeasurement(config, { ...values, [Object.keys(values)[0]]: -1 }));
    assert.throws(() => calculateMeasurement(config, { ...values, [Object.keys(values)[0]]: Infinity }));
    assert.throws(() => calculateMeasurement(config, { ...values, extra: 1 }));
  });
}
test("unit options hide Cft while legacy materials and snapshots retain volume calculations", async () => {
  assert.equal(unitNames.length, 15); assert.equal(unitNames.includes("Cft"), false);
  const fields = ["length", "width", "height", "quantity"].map((fieldKey) => ({ fieldKey, label: fieldKey, required: true, min: 0 }));
  const old = { isActive: true, measurementType: "VOLUME", formula: "length * width * height * quantity", resultUnit: "Cubic ft.", fields };
  assert.equal(calculateMeasurement(resolveMeasurementConfiguration(old, "Cft"), { length: 2, width: 3, height: 4, quantity: 2 }).result, 48);
  const id = new mongoose.Types.ObjectId();
  const legacy = new Material({ materialName: "Legacy", materialCategory: "Old", unitOfMeasurement: "Cft", purchasePrice: 1, createdBy: id });
  assert.equal(await legacy.validate().then(() => true, () => false), true);
  const res = { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  await controller.getMaterialUnits({ user: { role: "Admin" } }, res);
  assert.equal(res.body.data.includes("Cft"), false); assert.equal(res.body.data.length, 15);
});

test("new Cft materials are rejected without invalidating existing records", async () => {
  const res = { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  await controller.createMaterial({ user: { role: "Admin" }, body: { unitOfMeasurement: "Cft", measurementValues: { length: 1, width: 1, height: 1, quantity: 1 } } }, res);
  assert.equal(res.code, 400);
});
