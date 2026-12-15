const cents = (value) => Math.round(Number(value) * 100);

export function savedSectionSummary(items = []) {
  if (!items.length || items.some((item) => !item.measurementSnapshot?.sectionGst || !["AREA", "VOLUME", "FIXED"].includes(item.measurementSnapshot?.calculationMethod) || ![item.taxableAmount, item.gstAmount].every((value) => value != null && Number.isFinite(Number(value))))) return null;
  const sections = {};
  const itemTaxes = [];
  for (const [index, item] of items.entries()) {
    const key = item.measurementSnapshot.calculationMethod === "FIXED" ? "B" : "A";
    const section = sections[key] ||= { subtotal: 0, tax: 0, count: 0 };
    const before = Math.floor(section.tax / 2);
    const tax = cents(item.gstAmount);
    section.subtotal += cents(item.taxableAmount);
    section.tax += tax;
    section.count += 1;
    const cgst = Math.floor(section.tax / 2) - before;
    itemTaxes[index] = { cgst: cgst / 100, sgst: (tax - cgst) / 100 };
  }
  for (const section of Object.values(sections)) {
    if (section.tax % 2 !== 0) return null;
    section.cgst = section.tax / 200;
    section.sgst = section.cgst;
    section.total = (section.subtotal + section.tax) / 100;
    section.subtotal /= 100;
  }
  return { sections, itemTaxes };
}
