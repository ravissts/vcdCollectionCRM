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
  ["siteVisitRequired", "Site Visit Required"],
];

const notes = [
  ["otherCustomizations", "Other Customizations"],
  ["additionalNotes", "Additional Notes"],
];

const inputStyle = "mt-1.5 w-full rounded-lg border border-[#E4E0D8] bg-white px-3 py-2 text-sm text-[#252525] outline-none focus:border-[#B99550]";
const labelStyle = "block min-w-0 text-xs font-medium text-[#555149]";

function fieldValue(requirements, name, type) {
  const value = requirements[name] ?? "";
  return type === "date" ? value.slice(0, 10) : value;
}

function LeadRequirementsForm({ requirements = {}, onSave, saving }) {
  const handleSubmit = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const changes = {};

    for (const [name, , type] of [...fields, ...notes]) {
      const value = form.get(name).trim();
      if (value === String(fieldValue(requirements, name, type))) continue;
      if (type === "number" && value === "") continue;
      changes[name] = type === "number" ? Number(value) : type === "date" ? value || null : value;
    }

    for (const [name] of work) {
      const checked = form.has(name);
      if (checked !== Boolean(requirements[name])) changes[name] = checked;
    }

    onSave(changes);
  };

  return (
    <form id="lead-requirements-form" onSubmit={handleSubmit}>
      <fieldset disabled={saving} className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2">
          {fields.map(([name, label, type = "text"]) => (
            <label key={name} className={labelStyle}>
              {label}
              <input
                name={name}
                type={type}
                defaultValue={fieldValue(requirements, name, type)}
                min={type === "number" ? 0 : undefined}
                step={type === "number" && name !== "numberOfRooms" ? "any" : undefined}
                className={inputStyle}
              />
            </label>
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

        {notes.map(([name, label]) => (
          <label key={name} className={labelStyle}>
            {label}
            <textarea name={name} rows={3} defaultValue={requirements[name] ?? ""} className={`${inputStyle} resize-y`} />
          </label>
        ))}
      </fieldset>
    </form>
  );
}

export default LeadRequirementsForm;
