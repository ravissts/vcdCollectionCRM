const fields = [
  ["numberOfRooms", "Number of Rooms", "number"],
  ["areaSqFt", "Area (Sq. Ft.)", "number"],
  ["kitchenRequirement", "Kitchen Requirement"],
  ["wardrobeRequirement", "Wardrobe Requirement"],
  ["livingRoomRequirement", "Living Room Requirement"],
  ["bedroomRequirement", "Bedroom Requirement"],
  ["furnitureRequirement", "Furniture Requirement"],
  ["customerBudget", "Customer Budget", "number"],
  ["expectedCompletionDate", "Expected Completion Date", "date"],
];

const work = [
  ["falseCeiling", "False Ceiling"],
  ["flooring", "Flooring"],
  ["electricalWork", "Electrical Work"],
  ["civilWork", "Civil Work"],
  ["modularKitchen", "Modular Kitchen"],
];

const customerRequirements = ["customerRequirements", "Customer Requirements"];
const interiorWorkRequirements = ["interiorWorkRequirements", "Interior Work Requirements"];
const notes = [
  ["otherCustomizations", "Other Customizations"],
  ["additionalNotes", "Additional Notes"],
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

function RequirementTextarea({ field: [name, label], requirements }) {
  const id = `lead-requirements-${name}`;
  return (
    <div>
      <label htmlFor={id} className={labelStyle}>{label}</label>
      <textarea id={id} name={name} rows={3} defaultValue={requirements[name] ?? ""} className={`${inputStyle} resize-y`} />
    </div>
  );
}

function LeadRequirementsForm({ requirements = {}, onSave, saving }) {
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
        <RequirementTextarea field={customerRequirements} requirements={requirements} />

        <div className="grid gap-3 sm:grid-cols-2">
          {fields.map(([name, label, type = "text"]) => (
            <div key={name} className="min-w-0">
              <label className={labelStyle}>
                {label}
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
                <p id="lead-completion-date-hint" className={`mt-1 ${labelStyle}`}>Enter a corrected completion date. The saved year is out of range.</p>
              )}
            </div>
          ))}
        </div>

        <fieldset className="rounded-lg border border-[#E4E0D8] p-3">
          <legend className="px-1 text-xs font-semibold text-[#555149]">Required Interior Work</legend>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {work.map(([name, label]) => (
              <label key={name} className="flex items-center gap-2 text-xs text-[#555149]">
                <input name={name} type="checkbox" defaultChecked={Boolean(requirements[name])} className="size-4 shrink-0 accent-[#A1844B]" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        <RequirementTextarea field={interiorWorkRequirements} requirements={requirements} />

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0">
            <label htmlFor="lead-site-visit-required" className={labelStyle}>Site Visit Requirement</label>
            <select id="lead-site-visit-required" name="siteVisitRequired" defaultValue={String(Boolean(requirements.siteVisitRequired))} className={inputStyle}>
              <option value="false">No</option>
              <option value="true">Yes</option>
            </select>
          </div>
        </div>

        {notes.map((field) => (
          <RequirementTextarea key={field[0]} field={field} requirements={requirements} />
        ))}
      </fieldset>
    </form>
  );
}

export default LeadRequirementsForm;
