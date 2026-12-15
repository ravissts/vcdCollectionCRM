function invalid(message) {
  const error = new Error(message);
  error.status = 400;
  throw error;
}

function decimal(value, label, positive = false) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || (positive && value <= 0)) {
    invalid(`${label} must be a ${positive ? "positive" : "non-negative"} finite number`);
  }
  const [coefficient, exponentText = "0"] = value.toString().toLowerCase().split("e");
  const [whole, fraction = ""] = coefficient.split(".");
  const exponent = Number(exponentText) - fraction.length;
  let numerator = BigInt(whole + fraction);
  let denominator = 1n;
  if (exponent >= 0) numerator *= 10n ** BigInt(exponent);
  else denominator = 10n ** BigInt(-exponent);
  return { numerator, denominator };
}

function rounded(numerator, denominator) {
  return (numerator * 2n + denominator) / (2n * denominator);
}

function safe(value, label) {
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) invalid(`${label} is too large`);
  return value;
}

function amount(value, label) {
  const number = decimal(value, label);
  return safe(rounded(number.numerator * 100n, number.denominator), label);
}

function calculateMaterialRate(purchasePrice, profitMarkup = 0) {
  const price = decimal(purchasePrice, "Purchase price");
  const markup = decimal(profitMarkup, "Profit markup");
  return Number(safe(rounded(price.numerator * (markup.denominator * 100n + markup.numerator), price.denominator * markup.denominator), "Quotation rate")) / 100;
}

function calculateQuotation(items, discountAmount, additionalCharges, options = {}) {
  const rows = items.map((item) => {
    const quantity = decimal(item.quantity, "Quantity", true);
    const rate = amount(item.estimatedRate, "Estimated rate");
    const gst = decimal(item.gstRate, "GST rate");
    const estimatedAmount = safe(rounded(quantity.numerator * rate, quantity.denominator), "Estimated amount");
    return { ...item, estimatedRate: Number(rate) / 100, estimatedAmount, gst };
  });
  const subtotal = safe(rows.reduce((sum, row) => sum + row.estimatedAmount, 0n), "Subtotal");
  const discount = amount(discountAmount, "Discount");
  const charges = amount(additionalCharges, "Additional charges");
  if (discount > subtotal) invalid("Discount cannot exceed subtotal");

  const allocations = rows.map((row, index) => {
    const product = discount * row.estimatedAmount;
    return { index, cents: subtotal ? product / subtotal : 0n, remainder: subtotal ? product % subtotal : 0n };
  });
  let remaining = discount - allocations.reduce((sum, allocation) => sum + allocation.cents, 0n);
  const ranked = [...allocations].sort((first, second) => first.remainder === second.remainder ? first.index - second.index : first.remainder > second.remainder ? -1 : 1);
  for (const allocation of ranked) {
    if (remaining === 0n) break;
    allocation.cents += 1n;
    remaining -= 1n;
  }

  let sectionTaxes;
  if (options.sectionGst) {
    sectionTaxes = rows.map(() => 0n);
    for (const section of ["A", "B"]) {
      const indices = rows.map((row, index) => ({ row, index })).filter(({ row }) => (row.measurementSnapshot?.calculationMethod === "FIXED" ? "B" : "A") === section);
      const taxable = indices.reduce((sum, { row, index }) => sum + row.estimatedAmount - allocations[index].cents, 0n);
      const tax = 2n * rounded(taxable * 9n, 100n);
      const shares = indices.map(({ row, index }) => {
        const amount = row.estimatedAmount - allocations[index].cents;
        return { index, cents: taxable ? tax * amount / taxable : 0n, remainder: taxable ? tax * amount % taxable : 0n };
      });
      let remainder = tax - shares.reduce((sum, share) => sum + share.cents, 0n);
      for (const share of [...shares].sort((a, b) => a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1)) {
        if (!remainder) break;
        share.cents += 1n; remainder -= 1n;
      }
      for (const share of shares) sectionTaxes[share.index] = share.cents;
    }
  }

  let totalGst = 0n;
  const calculatedItems = rows.map(({ gst, estimatedAmount, ...item }, index) => {
    const taxable = estimatedAmount - allocations[index].cents;
    const tax = safe(sectionTaxes ? sectionTaxes[index] : rounded(taxable * gst.numerator, gst.denominator * 100n), "GST amount");
    totalGst = safe(totalGst + tax, "Total GST");
    return { ...item, estimatedAmount: Number(estimatedAmount) / 100, allocatedDiscount: Number(allocations[index].cents) / 100, taxableAmount: Number(taxable) / 100, gstAmount: Number(tax) / 100 };
  });
  const total = safe(subtotal - discount + totalGst + charges, "Total estimated cost");
  return { items: calculatedItems, subtotal: Number(subtotal) / 100, discountAmount: Number(discount) / 100, totalGst: Number(totalGst) / 100, additionalCharges: Number(charges) / 100, totalEstimatedCost: Number(total) / 100 };
}

module.exports = { calculateQuotation, calculateMaterialRate };
