import english from "../../locales/en/translation.json";
import { requirementLabels } from "./leadRequirementFields";

const valueGroups = {
  leadStatus: "leads.statuses",
  propertyType: "leads.properties",
  leadPriority: "leads.priorities",
  role: "roles",
};

export function leadValueLabel(t, field, value) {
  const group = valueGroups[field];
  if (!group || typeof value !== "string" || !value) return value;
  const key = field === "role" ? value : value.trim().toLowerCase().replace(/[\s-]+/g, "");
  return t(`${group}.${key}`, { defaultValue: value });
}

export function leadLocale(i18n) {
  return i18n.resolvedLanguage === "ja" ? "ja-JP" : "en-IN";
}

export function leadDate(value, locale, options = {}) {
  if (!value) return "";
  // A calendar date is displayed in UTC so it cannot move to the previous day.
  const calendarDate = String(value).slice(0, 10);
  const date = new Date(`${calendarDate}T00:00:00Z`);
  return Number.isNaN(date.getTime())
    ? String(value)
    : new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(date);
}

const normalizeMessage = (message) => message?.trim().replace(/\.$/, "");
const errors = new Map(
  [
    ["leads.errors", english.leads.errors],
    ["requirements", english.requirements],
    ["activity", english.activity],
  ].flatMap(([group, entries]) => Object.entries(entries)
    .filter(([, message]) => typeof message === "string")
    .map(([key, message]) => [normalizeMessage(message), `${group}.${key}`]))
);

errors.set("This role has read-only lead access", "leads.errors.readOnly");
errors.set("Only Admin can create leads", "leads.errors.adminRequired");
errors.set("Only Admin can delete leads", "leads.errors.adminRequired");
errors.set("Lead not found", "leads.errors.notFound");
errors.set("Unable to assign the selected leads", "leads.errors.assign");

export function leadErrorLabel(t, { message, fallback }) {
  if (normalizeMessage(message) === "Mobile number must contain exactly 10 digits") return t("leadForm.mobileValidation", { defaultValue: "Mobile number must contain exactly 10 digits" });
  const key = errors.get(normalizeMessage(message));
  if (key) return t(key);
  const fields = message?.match(/^You are not allowed to update: (.+)$/)?.[1];
  if (fields) {
    return t("leads.errors.forbiddenFields", {
      fields: fields.split(", ").map((field) => leadFieldLabel(t, field)).join(", "),
    });
  }
  return t(fallback);
}

export function leadFieldLabel(t, field) {
  const name = field.split(".").at(-1);
  const isRequirement = field.startsWith("requirements.");
  const group = isRequirement ? "requirements.fields" : "leads.fields";
  if (isRequirement && requirementLabels.has(name)) {
    return t(`${group}.${name}`, { defaultValue: requirementLabels.get(name) });
  }
  const label = name
    .replace(/([a-z\d])([A-Z])/g, "$1 $2")
    .replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
  return t(`${group}.${name}`, { defaultValue: label });
}
