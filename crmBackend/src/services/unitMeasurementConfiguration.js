const field = (fieldKey, label, unit = "") => ({ fieldKey, label, unit, dataType: "Number", required: true, min: 0 });
const units = {
  "Sq.ft": { measurementType: "AREA", fields: [field("length", "Length", "ft"), field("width", "Width", "ft")], operands: ["length", "width"] },
  "Sq.m": { measurementType: "AREA", fields: [field("length", "Length", "m"), field("width", "Width", "m")], operands: ["length", "width"] },
  Rft: { measurementType: "LENGTH", fields: [field("length", "Length", "ft")], operands: ["length"] },
  Kg: { measurementType: "QUANTITY", fields: [field("weight", "Weight", "kg")], operands: ["weight"] },
  Gm: { measurementType: "QUANTITY", fields: [field("weight", "Weight", "g")], operands: ["weight"] },
  Ltr: { measurementType: "QUANTITY", fields: [field("volume", "Volume", "Ltr")], operands: ["volume"] },
};
for (const unit of ["Nos", "Set", "Pcs", "Bag", "Box", "Roll", "Sheet", "Bundle", "Pair"]) units[unit] = { measurementType: "QUANTITY", fields: [field("quantity", "Quantity", unit)], operands: ["quantity"] };
function unitMeasurementConfiguration(unit) {
  const config = units[unit];
  return config ? { ...config, fields: config.fields.map((entry) => ({ ...entry })), operands: [...config.operands], formula: config.operands.join(" * "), resultUnit: unit, isActive: true, calculationVersion: 2 } : null;
}
module.exports = { unitMeasurementConfiguration, unitNames: Object.keys(units) };
