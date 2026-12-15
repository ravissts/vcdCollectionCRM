const standardFields = {
  AREA: ["length", "width", "quantity"],
  LENGTH: ["length", "quantity"],
  VOLUME: ["length", "width", "height", "quantity"],
  QUANTITY: ["quantity"],
};

function calculateMeasurement(config, values) {
  if (!config || !config.isActive) throw new Error("An active measurement configuration is required.");
  const operands = config.calculationVersion === 2 ? config.operands : standardFields[config.measurementType];
  if (!Array.isArray(operands) || !operands.length) throw new Error("Custom measurement calculation is not supported.");
  if (!values || typeof values !== "object" || Array.isArray(values)) throw new Error("Measurement values must be an object.");
  const fields = new Map(config.fields.map((field) => [field.fieldKey, field]));
  if (Object.keys(values).some((key) => !fields.has(key))) throw new Error("Unknown measurement field.");
  const clean = {};
  for (const [key, field] of fields) {
    const value = values[key];
    if (value === undefined || value === null || value === "") {
      if (field.required || operands.includes(key)) throw new Error(`${field.label} is required.`);
      continue;
    }
    if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`${field.label} must be a number.`);
    if ((field.min != null && value < field.min) || (field.max != null && value > field.max)) throw new Error(`${field.label} is outside its allowed range.`);
    clean[key] = value;
  }
  if (operands.some((key) => !fields.has(key) || clean[key] === undefined)) throw new Error("Measurement configuration is missing required calculation fields.");
  const result = operands.reduce((product, key) => product * clean[key], 1);
  if (!Number.isFinite(result) || (config.calculationVersion === 2 && result <= 0)) throw new Error("Calculated measurement must be a positive finite number.");
  return { values: clean, result, resultUnit: config.resultUnit };
}
module.exports = { calculateMeasurement };
