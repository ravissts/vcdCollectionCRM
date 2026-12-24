import { useTranslation } from "react-i18next";
import { leadDate, leadLocale, leadRequirementDescription, leadValueLabel } from "./leadDisplay";
import { useState } from "react";
import { commonFields, projectTypes, projectWorkFields, propertyTypes } from "./leadRequirementFields";

const inputStyle = "mt-1.5 w-full rounded-lg border border-[#E4E0D8] bg-white px-3 py-2 text-sm text-[#252525] outline-none focus:border-[#B99550]";
const labelStyle = "block min-w-0 text-xs font-medium text-[#555149]";
const minCompletionDate = "1000-01-01";
const maxCompletionDate = "9999-12-31";

function fieldValue(requirements, name, type) {
  const value = requirements[name];
  if (type === "checkbox") return Boolean(value);
  if (type === "countCheckbox") return requirements.workSelections?.[name] ?? (value > 0);
  if (type === "boolean") return value == null ? "" : String(value);
  if (type !== "date") return value ?? "";
  const date = String(value ?? "").slice(0, 10);
  return /^[1-9]\d{3}-\d{2}-\d{2}$/.test(date) ? date : "";
}

function RequirementInput({ field: [name, label, type = "text", options], requirements, t, checked, onCheckedChange }) {
  const value = fieldValue(requirements, name, type);
  const title = t(`requirements.fields.${name}`, { defaultValue: label || name });
  const invalidDate = type === "date" && requirements[name] && !value;
  let control;

  switch (type) {
    case "checkbox":
    case "countCheckbox":
      return (
        <label className="flex items-center gap-2 text-xs text-[#555149]">
          <input name={name} type="checkbox" checked={checked ?? value} onChange={onCheckedChange} className="size-4 shrink-0 accent-[#A1844B]" />
          {title}
        </label>
      );
    case "textarea":
      control = <textarea name={name} rows={3} defaultValue={value} className={`${inputStyle} resize-y`} />;
      break;
    case "boolean":
    case "select":
      control = (
        <select name={name} defaultValue={value} className={inputStyle}>
          <option value="" disabled={type === "boolean"}>{t("common.select", { defaultValue: "Select" })}</option>
          {type === "boolean" ? (
            <>
              <option value="false">{t("common.no")}</option>
              <option value="true">{t("common.yes")}</option>
            </>
          ) : options.map((option) => <option key={option} value={option}>{leadValueLabel(t, name, option)}</option>)}
        </select>
      );
      break;
    default:
      control = (
        <input
          name={name}
          type={type}
          defaultValue={value}
          min={type === "date" ? minCompletionDate : type === "number" ? 0 : undefined}
          max={type === "date" ? maxCompletionDate : undefined}
          step={name === "areaSqFt" ? "any" : undefined}
          aria-describedby={invalidDate ? "lead-completion-date-hint" : undefined}
          className={inputStyle}
        />
      );
  }

  return (
    <div className={type === "textarea" ? "sm:col-span-2" : undefined}>
      <label className={labelStyle}>{title}{control}</label>
      {invalidDate && (
        <p id="lead-completion-date-hint" className={labelStyle}>{t("requirements.invalidSavedDate")}</p>
      )}
    </div>
  );
}

function RequirementValue({ label, value }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-[#555149]">{label}</dt>
      <dd className="mt-1 whitespace-pre-wrap break-words text-sm text-[#252525]">
        {value === "" || value == null ? "—" : value}
      </dd>
    </div>
  );
}

function ProjectInformation({ lead, projectType, onProjectTypeChange }) {
  const { t, i18n } = useTranslation();
  const locale = leadLocale(i18n);
  const currency = new Intl.NumberFormat(locale, { style: "currency", currency: "INR" });
  const information = [
    ["propertyType", "Property Type", leadValueLabel(t, "propertyType", lead.propertyType)],
    ["projectType", "Project Type", leadValueLabel(t, "projectType", lead.projectType)],
    ["estimatedProjectBudget", "Project Budget", lead.estimatedProjectBudget == null ? "" : currency.format(lead.estimatedProjectBudget)],
    ["expectedStartDate", "Expected Start Date", leadDate(lead.expectedStartDate, locale)],
    ["requirementDescription", "Additional Requirements", leadRequirementDescription(lead, i18n)],
    ["city", "City", lead.city],
  ];

  return (
    <section className="space-y-3">
      <h3 className="text-sm font-semibold text-[#252525]">{t("leads.sections.project")}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        {information.map(([name, label, value]) => {
          const options = name === "propertyType" ? propertyTypes : name === "projectType" ? projectTypes : null;
          const title = t(`leads.fields.${name}`, { defaultValue: label });
          if (name === "requirementDescription" && onProjectTypeChange) {
            return <label key={name} className={labelStyle}>{title}<textarea name="requirementDescription" rows={3} defaultValue={lead.requirementDescription || ""} className={`${inputStyle} resize-y`} /></label>;
          }
          if (!onProjectTypeChange || !options) {
            return <dl key={name}><RequirementValue label={title} value={value} /></dl>;
          }

          const saved = lead[name] ?? "";
          const selection = name === "projectType"
            ? { value: projectType, onChange: (event) => onProjectTypeChange(event.target.value) }
            : { defaultValue: saved };
          const id = `lead-requirements-${name}`;
          return (
            <div key={name}>
              <label htmlFor={id} className={labelStyle}>{title}</label>
              <select name={name} id={id} {...selection} className={inputStyle}>
                <option value="" disabled>{t("common.select", { defaultValue: "Select" })}</option>
                {saved && !options.includes(saved) && <option value={saved} disabled>{value}</option>}
                {options.map((type) => <option key={type} value={type}>{leadValueLabel(t, name, type)}</option>)}
              </select>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function LeadRequirementsForm({ lead, onSave, saving }) {
  const { t } = useTranslation();
  const [projectType, setProjectType] = useState(lead.projectType ?? "");
  const [checkedDraft, setCheckedDraft] = useState({});
  const requirements = lead.requirements ?? {};
  const activeFields = projectWorkFields.get(projectType) ?? [];

  const handleSubmit = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const changes = {};
    const workSelections = {};

    for (const [name, , type] of [...commonFields, ...activeFields]) {
      const previous = fieldValue(requirements, name, type);
      const value = typeof previous === "boolean" ? form.has(name) : String(form.get(name) ?? "").trim();
      if (value === (typeof previous === "boolean" ? previous : String(previous).trim())) continue;

      switch (type) {
        case "countCheckbox":
          workSelections[name] = value;
          break;
        case "number":
          changes[name] = value === "" ? null : Number(value);
          break;
        case "date":
        case "select":
          changes[name] = value || null;
          break;
        case "boolean":
          if (value !== "") changes[name] = value === "true";
          break;
        default:
          changes[name] = value;
      }
    }

    if (Object.keys(workSelections).length) changes.workSelections = workSelections;
    const update = Object.keys(changes).length ? { requirements: changes } : {};
    if (form.has("requirementDescription")) {
      const description = String(form.get("requirementDescription") || "").trim();
      if (description !== String(lead.requirementDescription || "").trim()) update.requirementDescription = description;
    }
    for (const [name, options] of [["propertyType", propertyTypes], ["projectType", projectTypes]]) {
      const value = form.get(name);
      if (options.includes(value) && value !== lead[name]) update[name] = value;
    }
    onSave(update);
  };

  const renderInputs = (items) => items.map((field) => (
    <RequirementInput
      key={field[0]}
      field={field}
      requirements={requirements}
      t={t}
      checked={checkedDraft[field[0]]}
      onCheckedChange={(event) => {
        const { name, checked } = event.target;
        setCheckedDraft((draft) => ({ ...draft, [name]: checked }));
      }}
    />
  ));

  return (
    <form id="lead-requirements-form" onSubmit={handleSubmit}>
      <fieldset disabled={saving} className="space-y-5">
        <ProjectInformation lead={lead} projectType={projectType} onProjectTypeChange={setProjectType} />
        <div className="grid gap-3 sm:grid-cols-2">{renderInputs(commonFields)}</div>
        {activeFields.length > 0 && (
          <fieldset className="rounded-lg border border-[#E4E0D8] p-3">
            <legend className="px-1 text-xs font-semibold text-[#555149]">{leadValueLabel(t, "projectType", projectType)}</legend>
            <div className="grid gap-3 sm:grid-cols-2">{renderInputs(activeFields)}</div>
          </fieldset>
        )}
      </fieldset>
    </form>
  );
}

export default LeadRequirementsForm;

export function LeadRequirementsReadOnly({ lead }) {
  const { t, i18n } = useTranslation();
  const requirements = lead.requirements ?? {};
  const activeFields = projectWorkFields.get(lead.projectType) ?? [];

  const locale = leadLocale(i18n);
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 20 });
  const renderValues = (fields) => fields.map(([name, label, type]) => {
    const value = requirements[name];
    let display = type === "countCheckbox" || type === "checkbox" ? fieldValue(requirements, name, type) : value;
    if (type === "date") display = leadDate(value, locale);
    if (typeof display === "number") display = number.format(display);
    if (typeof display === "boolean") display = t(display ? "common.yes" : "common.no");
    if (type === "select") display = leadValueLabel(t, name, display);

    return <RequirementValue key={name} label={t(`requirements.fields.${name}`, { defaultValue: label || name })} value={display} />;
  });

  return (
    <div className="space-y-5">
      <ProjectInformation lead={lead} />
      <dl className="grid gap-3 sm:grid-cols-2">{renderValues(commonFields)}</dl>
      {activeFields.length > 0 && (
        <section className="rounded-lg border border-[#E4E0D8] p-3">
          <h3 className="mb-2 text-xs font-semibold text-[#555149]">{leadValueLabel(t, "projectType", lead.projectType)}</h3>
          <dl className="grid gap-3 sm:grid-cols-2">{renderValues(activeFields)}</dl>
        </section>
      )}
    </div>
  );
}
