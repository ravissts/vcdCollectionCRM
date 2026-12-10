function decimal(value) {
  const number = Number(value);
  if (value === "" || !Number.isFinite(number) || number < 0) return null;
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

export function calculatePreview(items, discountValue, chargesValue) {
  const discount = money(discountValue === "" ? 0 : discountValue);
  const charges = money(chargesValue === "" ? 0 : chargesValue);
  if (discount === null || charges === null) return null;
  const rows = items.map((item) => {
    const quantity = decimal(item.quantity);
    const rate = money(item.estimatedRate);
    const gst = decimal(item.gstRate);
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
  const taxes = rows.map((row, index) => rounded((row.amount - allocations[index].cents) * row.gst.numerator, row.gst.denominator * 100n));
  const totalGst = taxes.reduce((sum, tax) => sum + tax, 0n);
  const output = [subtotal, discount, charges, totalGst, subtotal - discount + totalGst + charges, ...rows.map((row) => row.amount), ...taxes];
  if (output.some((value) => value > BigInt(Number.MAX_SAFE_INTEGER))) return null;
  return { subtotal: Number(subtotal) / 100, discount: Number(discount) / 100, charges: Number(charges) / 100, totalGst: Number(totalGst) / 100, total: Number(subtotal - discount + totalGst + charges) / 100, rows: rows.map((row, index) => ({ amount: Number(row.amount) / 100, gst: Number(taxes[index]) / 100 })) };
}
