export function materialMessage(t, message) {
  const messages = t("materialUi.messages", { returnObjects: true });
  const validation = t("materialUi.serverValidation", { returnObjects: true });
  return messages?.[message] || validation?.[message] || message;
}

const billingUnitKeys = { "Sq.ft": "squareFoot", "Sq.m": "squareMeter", Cft: "cubicFoot", "Cu.m": "cubicMeter", Pcs: "pieces", Set: "set", Kg: "kilogram", Ltr: "litre", Box: "box", Roll: "roll", Sheet: "sheet", Point: "point", Job: "job" };

export function materialUnitLabel(t, unit) {
  return billingUnitKeys[unit] ? t(`materialUi.billingUnits.${billingUnitKeys[unit]}`) : unit;
}

export function localizeMaterialValidity(field, t) {
  field.setCustomValidity("");
  const validity = field.validity;
  if (validity.valueMissing) field.setCustomValidity(t("materialUi.validation.required"));
  else if (validity.badInput || validity.typeMismatch) field.setCustomValidity(t("materialUi.validation.invalid"));
  else if (validity.rangeUnderflow) field.setCustomValidity(t("materialUi.validation.minimum", { min: field.min }));
  else if (validity.rangeOverflow) field.setCustomValidity(t("materialUi.validation.maximum", { max: field.max }));
  else if (validity.stepMismatch) field.setCustomValidity(t("materialUi.validation.step"));
}
