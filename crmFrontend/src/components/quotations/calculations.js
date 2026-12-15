const operands = { AREA: ["length", "width", "quantity"], LENGTH: ["length", "quantity"], VOLUME: ["length", "width", "height", "quantity"], QUANTITY: ["quantity"] };
const formulas = { AREA: "length*width*quantity", LENGTH: "length*quantity", VOLUME: "length*width*height*quantity", QUANTITY: "quantity" };
export function measurementOperands(config) { return config?.calculationVersion === 2 ? config.operands : operands[config?.measurementType]; }
export function supportedConfiguration(config) {
  const keys = measurementOperands(config);
  return Boolean(config?.isActive && Array.isArray(keys) && keys.length && typeof config.formula === "string" && (config.calculationVersion === 2 || config.formula.replace(/\s+/g, "").toLowerCase() === formulas[config.measurementType]) && Array.isArray(config.fields) && keys.every((key) => config.fields.some((field) => field.fieldKey === key)));
}
export function measurementQuantity(config, values) {
  const keys = measurementOperands(config);
  if (!supportedConfiguration(config)) return null;
  if (!values || typeof values !== "object" || Array.isArray(values) || Object.keys(values).some((key) => !config.fields.some((field) => field.fieldKey === key))) return null;
  const parsed = {};
  for (const field of config.fields) {
    const value = values?.[field.fieldKey];
    if (value === "" || value == null) { if (field.required || keys.includes(field.fieldKey)) return null; continue; }
    const number = Number(value);
    if (!Number.isFinite(number) || (field.min != null && number < field.min) || (field.max != null && number > field.max)) return null;
    parsed[field.fieldKey] = number;
  }
  const result = keys.reduce((product, key) => product * parsed[key], 1);
  return Number.isFinite(result) && result > 0 ? result : null;
}

function decimal(value) {
  const number = Number(value);
  if (value == null || value === "" || !Number.isFinite(number) || number < 0) return null;
  const [coefficient, exponentText = "0"] = number.toString().toLowerCase().split("e");
  const [whole, fraction = ""] = coefficient.split(".");
  const exponent = Number(exponentText) - fraction.length;
  let numerator = BigInt(whole + fraction);
  let denominator = 1n;
  if (exponent >= 0) numerator *= 10n ** BigInt(exponent);
  else denominator = 10n ** BigInt(-exponent);
  return { numerator, denominator };
}

const rounded = (numerator, denominator) => (numerator * 2n + denominator) / (2n * denominator);
const money = (value) => { const parsed = decimal(value); return parsed && rounded(parsed.numerator * 100n, parsed.denominator); };

export function calculateItemAmount(quantityValue, rateValue) {
  const quantity = decimal(quantityValue);
  const rate = money(rateValue);
  if (!quantity || quantity.numerator === 0n || rate === null) return null;
  const amount = rounded(quantity.numerator * rate, quantity.denominator);
  return amount > BigInt(Number.MAX_SAFE_INTEGER) ? null : Number(amount) / 100;
}

export function calculateMaterialRate(purchasePrice, profitMarkup = 0) {
  const price = decimal(purchasePrice);
  const markup = decimal(profitMarkup ?? 0);
  if (!price || !markup) return null;
  const cents = rounded(price.numerator * (markup.denominator * 100n + markup.numerator), price.denominator * markup.denominator);
  return cents > BigInt(Number.MAX_SAFE_INTEGER) ? null : Number(cents) / 100;
}

export function calculatePreview(items, discountValue, chargesValue, options = {}) {
  const discount = money(discountValue === "" ? 0 : discountValue);
  const charges = money(chargesValue === "" ? 0 : chargesValue);
  if (discount === null || charges === null) return null;
  const rows = items.map((item) => {
    const quantity = decimal(item.quantity);
    const rate = money(item.estimatedRate);
    const gst = decimal(options.sectionGst ? 18 : item.gstRate);
    if (!quantity || quantity.numerator === 0n || rate === null || !gst || !item.materialId) return null;
    return { amount: rounded(quantity.numerator * rate, quantity.denominator), gst };
  });
  if (!rows.length || rows.some((row) => !row)) return null;
  const subtotal = rows.reduce((sum, row) => sum + row.amount, 0n);
  if (discount > subtotal) return null;
  const allocations = rows.map((row, index) => ({ index, cents: subtotal ? discount * row.amount / subtotal : 0n, remainder: subtotal ? discount * row.amount % subtotal : 0n }));
  let remaining = discount - allocations.reduce((sum, row) => sum + row.cents, 0n);
  for (const row of [...allocations].sort((first, second) => first.remainder === second.remainder ? first.index - second.index : first.remainder > second.remainder ? -1 : 1)) {
    if (!remaining) break;
    row.cents += 1n;
    remaining -= 1n;
  }
  let sections;
  let taxes;
  if (options.sectionGst) {
    taxes = rows.map(() => 0n);
    sections = {};
    for (const section of ["A", "B"]) {
      const indices = rows.map((row, index) => ({ row, index })).filter(({ index }) => (items[index].calculationMethod === "FIXED" ? "B" : "A") === section);
      const subtotal = indices.reduce((sum, { row, index }) => sum + row.amount - allocations[index].cents, 0n);
      const cgst = rounded(subtotal * 9n, 100n);
      const tax = 2n * cgst;
      const shares = indices.map(({ row, index }) => {
        const taxable = row.amount - allocations[index].cents;
        return { index, cents: subtotal ? tax * taxable / subtotal : 0n, remainder: subtotal ? tax * taxable % subtotal : 0n };
      });
      let remainder = tax - shares.reduce((sum, share) => sum + share.cents, 0n);
      for (const share of [...shares].sort((a, b) => a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1)) {
        if (!remainder) break;
        share.cents += 1n; remainder -= 1n;
      }
      for (const share of shares) taxes[share.index] = share.cents;
      sections[section] = { subtotal: Number(subtotal) / 100, cgst: Number(cgst) / 100, sgst: Number(cgst) / 100, total: Number(subtotal + tax) / 100 };
    }
  } else taxes = rows.map((row, index) => rounded((row.amount - allocations[index].cents) * row.gst.numerator, row.gst.denominator * 100n));
  const totalGst = taxes.reduce((sum, tax) => sum + tax, 0n);
  const output = [subtotal, discount, charges, totalGst, subtotal - discount + totalGst + charges, ...rows.map((row) => row.amount), ...taxes];
  if (output.some((value) => value > BigInt(Number.MAX_SAFE_INTEGER))) return null;
  return { subtotal: Number(subtotal) / 100, discount: Number(discount) / 100, charges: Number(charges) / 100, totalGst: Number(totalGst) / 100, total: Number(subtotal - discount + totalGst + charges) / 100, ...(sections ? { sections } : {}), rows: rows.map((row, index) => ({ amount: Number(row.amount) / 100, gst: Number(taxes[index]) / 100 })) };
}
import { calculateDirectMeasurement } from "../materials/measurementCalculation.js";

export function calculateQuotationMeasurement(row) {
  const perPiece = calculateDirectMeasurement({ ...row.measurementValues, calculationMethod: row.calculationMethod, dimensionUnit: row.dimensionUnit, unitOfMeasurement: row.unitOfMeasurement });
  if (perPiece === null || row.calculationMethod === "FIXED") return { perPiece, total: perPiece };
  const quantity = row.measurementValues?.requiredQuantity ?? 1;
  const numericQuantity = Number(quantity);
  const total = perPiece * numericQuantity;
  return { perPiece, total: quantity !== "" && quantity != null && Number.isFinite(numericQuantity) && numericQuantity > 0 && Number.isFinite(total) && total > 0 ? total : null };
}

export function materialMeasurementDefaults(material) {
  return { calculationMethod: material?.calculationMethod || "", unitOfMeasurement: material?.unitOfMeasurement || "", dimensionUnit: material?.dimensionUnit || "", measurementValues: {} };
}

export function updateQuotationMeasurement(values, field, value) {
  const measurements = { ...values };
  delete measurements.requiredQuantity;
  return { ...measurements, [field]: value };
}

