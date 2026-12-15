const { unitNames, unitMeasurementConfiguration } = require("./unitMeasurementConfiguration");
function unitKey(unit) {
  const value = String(unit || "").toLowerCase().replace(/[.\s]/g, "");
  return ({ runningft: "rft", runningfeet: "rft", cubicft: "cft", cubicfeet: "cft", g: "gm", gram: "gm", grams: "gm", litre: "ltr", litres: "ltr", liter: "ltr", liters: "ltr" })[value] || value;
}

// Only the existing supported multiplication operations are accepted; formula text is never evaluated.
function resolveSubcategoryConfiguration(config) {
  if (!config?.isActive || !Array.isArray(config.fields) || !config.fields.length || typeof config.formula !== "string" || !config.resultUnit) return null;
  const fields = config.fields.map((field) => field.toObject ? field.toObject() : { ...field });
  const keys = fields.map((field) => field.fieldKey);
  const parts = config.formula.replace(/\s+/g, "").toLowerCase().split("*");
  if (new Set(keys).size !== keys.length || parts.some((key) => !key || !keys.includes(key)) || new Set(parts).size !== parts.length) return null;
  const requiredDimensions = { AREA: ["length", "width"], LENGTH: ["length"], VOLUME: ["length", "width", "height"] }[config.measurementType];
  if (config.measurementType === "QUANTITY") {
    if (parts.length !== 1 || fields.length !== 1) return null;
  } else if (!requiredDimensions || requiredDimensions.some((key) => !parts.includes(key)) || parts.some((key) => !requiredDimensions.includes(key) && key !== "quantity")) return null;
  if (fields.some((field) => !field.fieldKey || !field.label || (field.dataType && field.dataType !== "Number"))) return null;
  return { measurementType: config.measurementType, fields, formula: config.formula, resultUnit: config.resultUnit, isActive: true, calculationVersion: 2, operands: parts };
}
function compatibleConfiguration(selected, unit) {
  const resolved = resolveSubcategoryConfiguration(selected);
  if (!resolved || unitKey(resolved.resultUnit) !== unitKey(unit)) return null;
  const expected = unitMeasurementConfiguration(unit);
  // Cft is retained only for legacy records; its saved volume settings remain authoritative.
  if (!expected) return unit === "Cft" && resolved.measurementType === "VOLUME" ? resolved : null;
  if (resolved.measurementType !== expected.measurementType) return null;
  for (const expectedField of expected.fields) {
    if (resolved.measurementType === "QUANTITY") {
      const inputUnit = resolved.fields[0]?.unit;
      if (inputUnit && unitKey(inputUnit) !== unitKey(expectedField.unit)) return null;
    } else {
      const field = resolved.fields.find((item) => item.fieldKey === expectedField.fieldKey);
      if (!field || unitKey(field.unit) !== unitKey(expectedField.unit)) return null;
    }
  }
  return resolved;
}
function resolveMeasurementConfiguration(base, unit) {
  if (!base?.isActive || !unit || typeof unit !== "string") return null;
  const mappings = base.unitConfigurations || {};
  const key = unit.replace(/\./g, "\uFF0E");
  const hasOverride = mappings instanceof Map ? mappings.has(key) : Object.prototype.hasOwnProperty.call(mappings, key);
  if (hasOverride) return compatibleConfiguration(mappings instanceof Map ? mappings.get(key) : mappings[key], unit);
  if (unitKey(base.resultUnit) === unitKey(unit)) return compatibleConfiguration(base, unit);
  // Templates require explicit opt-in and a valid, compatible base configuration.
  const baseUnit = unitNames.find((name) => unitKey(name) === unitKey(base.resultUnit)) || (unitKey(base.resultUnit) === "cft" ? "Cft" : null);
  if (base.allowUnitTemplateFallback !== true || !baseUnit || !compatibleConfiguration(base, baseUnit)) return null;
  return compatibleConfiguration(unitMeasurementConfiguration(unit), unit);
}
function allowedMeasurementUnits(config) {
  return unitNames.filter((unit) => resolveMeasurementConfiguration(config, unit));
}
module.exports = { resolveSubcategoryConfiguration, resolveMeasurementConfiguration, allowedMeasurementUnits };
