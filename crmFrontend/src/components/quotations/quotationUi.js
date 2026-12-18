export function quotationMessage(t, message) {
  return t("quotationUi.messages", { returnObjects: true })?.[message] || t("quotationUi.workflowMessages", { returnObjects: true })?.[message] || t("quotationUi.extraMessages", { returnObjects: true })?.[message] || message;
}

const unitKeys = { "Sq.ft": "squareFoot", "Sq.m": "squareMeter", Cft: "cubicFoot", "Cu.m": "cubicMeter", Pcs: "pieces", Set: "set", Kg: "kilogram", Ltr: "litre", Box: "box", Roll: "roll", Sheet: "sheet", Point: "point", Job: "job" };
export function quotationUnit(t, unit, fallback = unit) {
  return unitKeys[unit] ? t(`materialUi.billingUnits.${unitKeys[unit]}`, { defaultValue: fallback }) : fallback;
}
