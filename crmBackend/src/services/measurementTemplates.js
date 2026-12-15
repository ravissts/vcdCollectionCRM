const dimension = (fieldKey, label) => ({ fieldKey, label, dataType: "Number", unit: "ft", required: true, min: 0 });
const quantity = () => ({ fieldKey: "quantity", label: "Quantity", dataType: "Number", unit: "", required: true, min: 0 });
const templates = {
  AREA: { fields: [dimension("length", "Length"), dimension("width", "Width"), quantity()], formula: "length * width * quantity", resultUnit: "Sq.ft." },
  LENGTH: { fields: [dimension("length", "Length"), quantity()], formula: "length * quantity", resultUnit: "Running ft." },
  VOLUME: { fields: [dimension("length", "Length"), dimension("width", "Width"), dimension("height", "Height"), quantity()], formula: "length * width * height * quantity", resultUnit: "Cubic ft." },
  QUANTITY: { fields: [quantity()], formula: "quantity", resultUnit: "Nos." },
};
// Explicit pairs avoid guessing for unfamiliar subcategories.
const mapping = {
  "board & panel materials": { plywood: "AREA", mdf: "AREA", hdhmr: "AREA", hdf: "AREA", "particle board": "AREA", "block board": "AREA", "wpc board": "AREA", "pvc board": "AREA" },
  "surface finishing materials": { laminate: "AREA", "acrylic sheet": "AREA", veneer: "AREA", "pvc laminate": "AREA", "edge banding": "LENGTH" },
  "hardware & accessories": { hinges: "QUANTITY", handles: "QUANTITY", handle: "QUANTITY" },
  "electrical materials": { bulb: "QUANTITY", bulbs: "QUANTITY", switch: "QUANTITY", switches: "QUANTITY" },
};
function getMeasurementTemplate(categoryName, subcategoryName) {
  const normalize = (name) => (name || "").trim().toLowerCase();
  const type = mapping[normalize(categoryName)]?.[normalize(subcategoryName)] || "QUANTITY";
  const template = templates[type];
  return { measurementType: type, ...template, fields: template.fields.map((field) => ({ ...field })) };
}
module.exports = { getMeasurementTemplate };
