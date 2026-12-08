import { useTranslation } from "react-i18next";
import { leadDate, leadLocale } from "./leadDisplay";

const fields = [
  ["numberOfRooms", "requirements.fields.numberOfRooms", "number"],
  ["areaSqFt", "requirements.fields.areaSqFt", "number"],
  ["kitchenRequirement", "requirements.fields.kitchenRequirement"],
  ["wardrobeRequirement", "requirements.fields.wardrobeRequirement"],
  ["livingRoomRequirement", "requirements.fields.livingRoomRequirement"],
  ["bedroomRequirement", "requirements.fields.bedroomRequirement"],
  ["furnitureRequirement", "requirements.fields.furnitureRequirement"],
  ["customerBudget", "requirements.fields.customerBudget", "number"],
  ["expectedCompletionDate", "requirements.fields.expectedCompletionDate", "date"],
];

const work = [
  ["falseCeiling", "requirements.fields.falseCeiling"],
  ["flooring", "requirements.fields.flooring"],
  ["electricalWork", "requirements.fields.electricalWork"],
  ["civilWork", "requirements.fields.civilWork"],
  ["modularKitchen", "requirements.fields.modularKitchen"],
];

const customerRequirements = ["customerRequirements", "requirements.fields.customerRequirements"];
const interiorWorkRequirements = ["interiorWorkRequirements", "requirements.fields.interiorWorkRequirements"];
const notes = [
  ["otherCustomizations", "requirements.fields.otherCustomizations"],
  ["additionalNotes", "requirements.fields.additionalNotes"],
];

const inputStyle = "mt-1.5 w-full rounded-lg border border-[#E4E0D8] bg-white px-3 py-2 text-sm text-[#252525] outline-none focus:border-[#B99550]";
const labelStyle = "block min-w-0 text-xs font-medium text-[#555149]";
const minCompletionDate = "1000-01-01";
const maxCompletionDate = "9999-12-31";

function fieldValue(requirements, name, type) {
  const value = requirements[name] ?? "";
  if (type !== "date") return value;
  const date = value.split("T")[0];
  return /^[1-9]\d{3}-\d{2}-\d{2}$/.test(date) ? date : "";
}

function RequirementTextarea({ field: [name, label], requirements, t }) {
  const id = `lead-requirements-${name}`;
  return (
    <div>
      <label htmlFor={id} className={labelStyle}>{t(label)}</label>
      <textarea id={id} name={name} rows={3} defaultValue={requirements[name] ?? ""} className={`${inputStyle} resize-y`} />
    </div>
  );
}

function LeadRequirementsForm({ requirements = {}, onSave, saving }) {
  const { t } = useTranslation();
  const hasInvalidSavedDate =
    requirements.expectedCompletionDate && !fieldValue(requirements, "expectedCompletionDate", "date");

  const handleSubmit = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const changes = {};

    for (const [name, , type] of [customerRequirements, ...fields, interiorWorkRequirements, ...notes]) {
      const value = form.get(name).trim();
      if (value === String(fieldValue(requirements, name, type))) continue;
      if (type === "number" && value === "") continue;
      changes[name] = type === "number" ? Number(value) : type === "date" ? value || null : value;
    }

    for (const [name] of work) {
      const checked = form.has(name);
      if (checked !== Boolean(requirements[name])) changes[name] = checked;
    }

    const siteVisitRequired = form.get("siteVisitRequired") === "true";
    if (siteVisitRequired !== Boolean(requirements.siteVisitRequired)) {
      changes.siteVisitRequired = siteVisitRequired;
    }

    onSave(changes);
  };

  return (
    <form id="lead-requirements-form" onSubmit={handleSubmit}>
      <fieldset disabled={saving} className="space-y-5">
        <RequirementTextarea field={customerRequirements} requirements={requirements} t={t} />

        <div className="grid gap-3 sm:grid-cols-2">
          {fields.map(([name, label, type = "text"]) => (
            <div key={name} className="min-w-0">
              <label className={labelStyle}>
                {t(label)}
                <input
                  name={name}
                  type={type}
                  defaultValue={fieldValue(requirements, name, type)}
                  min={type === "date" ? minCompletionDate : type === "number" ? 0 : undefined}
                  max={type === "date" ? maxCompletionDate : undefined}
                  step={type === "number" && name !== "numberOfRooms" ? "any" : undefined}
                  aria-describedby={type === "date" && hasInvalidSavedDate ? "lead-completion-date-hint" : undefined}
                  className={inputStyle}
                />
              </label>
              {type === "date" && hasInvalidSavedDate && (
                <p id="lead-completion-date-hint" className={`mt-1 ${labelStyle}`}>{t("requirements.invalidSavedDate")}</p>
              )}
            </div>
          ))}
        </div>

        <fieldset className="rounded-lg border border-[#E4E0D8] p-3">
          <legend className="px-1 text-xs font-semibold text-[#555149]">{t("requirements.requiredWork")}</legend>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {work.map(([name, label]) => (
              <label key={name} className="flex items-center gap-2 text-xs text-[#555149]">
                <input name={name} type="checkbox" defaultChecked={Boolean(requirements[name])} className="size-4 shrink-0 accent-[#A1844B]" />
                {t(label)}
              </label>
            ))}
          </div>
        </fieldset>

        <RequirementTextarea field={interiorWorkRequirements} requirements={requirements} t={t} />

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0">
            <label htmlFor="lead-site-visit-required" className={labelStyle}>{t("requirements.fields.siteVisitRequired")}</label>
            <select id="lead-site-visit-required" name="siteVisitRequired" defaultValue={String(Boolean(requirements.siteVisitRequired))} className={inputStyle}>
              <option value="false">{t("common.no")}</option>
              <option value="true">{t("common.yes")}</option>
            </select>
          </div>
        </div>

        {notes.map((field) => (
          <RequirementTextarea key={field[0]} field={field} requirements={requirements} t={t} />
        ))}
      </fieldset>
    </form>
  );
}

export default LeadRequirementsForm;

function RequirementValue({ label, value }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-[#555149]">{label}</dt>
      <dd className="mt-1 whitespace-pre-wrap break-words text-sm text-[#252525]">
        {value === "" || value == null ? "?" : value}
      </dd>
    </div>
  );
}

export function LeadRequirementsReadOnly({ requirements = {} }) {
  const { t, i18n } = useTranslation();
  const locale = leadLocale(i18n);
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 20 });

  return (
    <dl className="space-y-5">
      <RequirementValue label={t(customerRequirements[1])} value={requirements[customerRequirements[0]]} />

      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map(([name, label, type]) => (
          <RequirementValue
            key={name}
            label={t(label)}
            value={type === "date"
              ? leadDate(requirements[name], locale)
              : typeof requirements[name] === "number" ? number.format(requirements[name]) : requirements[name]}
          />
        ))}
      </div>

      <div className="rounded-lg border border-[#E4E0D8] p-3">
        <dt className="mb-2 text-xs font-semibold text-[#555149]">{t("requirements.requiredWork")}</dt>
        <dd>
          <dl className="grid gap-3 sm:grid-cols-3">
            {work.map(([name, label]) => (
              <RequirementValue key={name} label={t(label)} value={t(requirements[name] ? "common.yes" : "common.no")} />
            ))}
          </dl>
        </dd>
      </div>

      <RequirementValue label={t(interiorWorkRequirements[1])} value={requirements[interiorWorkRequirements[0]]} />
      <RequirementValue label={t("requirements.fields.siteVisitRequired")} value={t(requirements.siteVisitRequired ? "common.yes" : "common.no")} />
      {notes.map(([name, label]) => (
        <RequirementValue key={name} label={t(label)} value={requirements[name]} />
      ))}
    </dl>
  );
}
