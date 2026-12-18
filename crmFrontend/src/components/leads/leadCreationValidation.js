import { duplicateLeadFields } from "./leadDuplicateValidation";

const validEmail = (value) => {
  const email = value.trim();
  return !email || (email.length <= 254 && email.indexOf("@") <= 64 && /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(email));
};

export function focusFirstLeadError(form, errors) {
  const first = errors.find((error) => error.field);
  const element = first && form?.elements.namedItem(first.field);
  if (element && typeof element.focus === "function") {
    element.scrollIntoView?.({ behavior: "smooth", block: "center" });
    element.focus({ preventScroll: true });
  }
}

export function validateLeadCreation(elements, leads, t) {
  const errors = [];
  const fields = Array.from(elements).filter((field) => field.name && field.willValidate);
  const values = Object.fromEntries(fields.map((field) => [field.name, field.value]));
  for (const field of fields) {
    const validity = field.validity;
    const label = t(`leads.fields.${field.name}`, { defaultValue: field.name });
    let message = "";
    if (validity.valueMissing || (field.name === "customerName" && !field.value.trim())) message = t("leadForm.validation.required", { field: label, defaultValue: `${label} is required.` });
    else if (field.name === "mobileNumber" && !validity.valid) message = t("leadForm.mobileValidation", { defaultValue: "Mobile number must contain exactly 10 digits" });
    else if (field.name === "alternateContactNumber" && field.value !== "" && !/^[0-9]{10}$/.test(field.value)) message = t("leadForm.validation.alternateMobile", { defaultValue: "Alternate mobile number must contain exactly 10 digits." });
    else if (field.name === "emailAddress" && !validEmail(field.value)) message = t("leadForm.validation.email", { defaultValue: "Enter a valid email address." });
    else if (field.name !== "emailAddress" && !validity.valid) message = t("leadForm.validation.invalid", { field: label, defaultValue: `Enter a valid ${label}.` });
    if (message) errors.push({ field: field.name, message });
  }
  const duplicates = duplicateLeadFields(leads, values);
  if (duplicates.mobileNumber && !errors.some((error) => error.field === "mobileNumber")) errors.push({ field: "mobileNumber", message: t("leadForm.duplicateMobile", { defaultValue: "Mobile number already exists" }) });
  if (duplicates.emailAddress && !errors.some((error) => error.field === "emailAddress")) errors.push({ field: "emailAddress", message: t("leadForm.duplicateEmail", { defaultValue: "Email address already exists" }) });
  return errors.sort((a, b) => fields.findIndex((field) => field.name === a.field) - fields.findIndex((field) => field.name === b.field));
}
