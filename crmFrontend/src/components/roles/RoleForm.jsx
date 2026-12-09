import { useState } from "react";

const permissionGroups = [
  ["Dashboard", [["dashboard:view", "View dashboard"]]],
  ["Leads", [
    ["leads:viewAll", "View all leads"],
    ["leads:viewTeam", "View team leads"],
    ["leads:viewAssigned", "View assigned leads"],
    ["leads:create", "Create leads"],
    ["leads:update", "Edit leads"],
    ["leads:delete", "Delete leads"],
    ["leads:import", "Import leads"],
    ["leads:assign", "Assign leads"],
    ["leads:reassign", "Reassign leads"],
    ["leads:bulkAssign", "Assign leads in bulk"],
    ["leads:verify", "Verify leads"],
    ["leads:approve", "Approve leads"],
    ["leads:reject", "Reject leads"],
    ["leads:updateRequirements", "Update customer requirements"],
    ["leads:updateStatus", "Update lead status"],
    ["leads:addNotes", "Add lead notes"],
    ["leads:viewActivity", "View lead activity"],
  ]],
  ["Sales Team", [
    ["users:manage", "Manage users"],
    ["salesTeam:monitorPerformance", "Monitor sales team performance"],
  ]],
  ["Quotations", [
    ["quotations:addEstimates", "Add estimated quotations"],
    ["quotations:reviewEstimates", "Review estimated quotations"],
  ]],
  ["Follow-ups", [
    ["followUps:view", "View follow-ups"],
    ["followUps:create", "Add follow-ups"],
    ["followUps:update", "Edit follow-ups"],
    ["followUps:delete", "Delete follow-ups"],
  ]],
  ["Site Visits", [["siteVisits:schedule", "Schedule site visits"]]],
  ["Reports", [["reports:view", "View reports"]]],
  ["Settings", [["settings:manage", "Manage settings"]]],
];

const knownPermissions = new Set(permissionGroups.flatMap(([, entries]) => entries.map(([key]) => key)));
const inputClass = "mt-1.5 w-full rounded-lg border border-[#E4E0D8] bg-white px-3 py-2 text-sm text-[#252525] focus:border-[#B99550] focus:outline-none";

function focusHeading(heading) {
  heading?.focus();
}

function RolePermissions({ permissions, onChange }) {
  const otherPermissions = Object.keys(permissions)
    .filter((key) => !knownPermissions.has(key))
    .sort()
    .map((key) => [key, key]);
  const groups = otherPermissions.length ? [...permissionGroups, ["Other permissions", otherPermissions]] : permissionGroups;

  return (
    <div className="gap-3 lg:columns-2 xl:columns-3">
      {groups.map(([group, entries]) => (
        <fieldset key={group} className="mb-3 min-w-0 break-inside-avoid rounded-lg border border-[#E4E0D8] px-3 pb-3 pt-1">
          <legend className="px-1 text-sm font-semibold text-[#252525]">{group}</legend>
          <div className="grid gap-2">
            {entries.map(([key, label]) => (
              <label key={key} className="flex items-start gap-2 break-words text-sm text-[#555149]">
                <input type="checkbox" name={key} checked={permissions[key] === true}
                  onChange={onChange ? (event) => onChange(key, event.target.checked) : undefined}
                  disabled={!onChange} className="mt-0.5 size-4 shrink-0 accent-[#B99550]" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}

export function RoleDetails({ role, onBack }) {
  return (
    <section className="overflow-hidden rounded-xl border border-[#E4E0D8] bg-[#FFFEFA]">
      <div className="space-y-5 px-5 py-5">
        <h2 tabIndex={-1} ref={focusHeading} className="text-lg font-semibold text-[#252525]">{role.name}</h2>
        <dl className="grid gap-4 text-sm text-[#555149] sm:grid-cols-2">
          <div>
            <dt className="font-semibold text-[#252525]">Role Type</dt>
            <dd>{role.isSystem ? "System" : "Custom"}</dd>
          </div>
          <div>
            <dt className="font-semibold text-[#252525]">Status</dt>
            <dd>{role.isActive ? "Active" : "Inactive"}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="font-semibold text-[#252525]">Description</dt>
            <dd className="whitespace-pre-wrap break-words">{role.description || "—"}</dd>
          </div>
        </dl>
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-[#252525]">Permissions</h3>
          <RolePermissions permissions={role.permissions ?? {}} />
        </div>
      </div>
      <div className="flex justify-end border-t border-[#E4E0D8] bg-[#F3F0E7] px-5 py-4">
        <button type="button" onClick={onBack}
          className="rounded-lg border border-[#E4E0D8] bg-[#FFFEFA] px-4 py-2 text-sm text-[#252525] hover:bg-white">
          Back to Roles
        </button>
      </div>
    </section>
  );
}

export default function RoleForm({ role, onSave, onCancel, saving }) {
  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [permissions, setPermissions] = useState(() => ({ ...role?.permissions }));
  const isSystem = Boolean(role?.isSystem);

  function handleSubmit(event) {
    event.preventDefault();
    if (saving || !name.trim()) return;
    const changes = { description: description.trim(), permissions };
    if (!isSystem) changes.name = name.trim();
    onSave(changes);
  }

  return (
    <form onSubmit={handleSubmit} className="overflow-hidden rounded-xl border border-[#E4E0D8] bg-[#FFFEFA]">
      <fieldset disabled={saving} className="space-y-5 px-5 py-5">
        <h2 tabIndex={-1} ref={focusHeading} className="text-lg font-semibold text-[#252525]">{role ? "Edit Role" : "Add New Role"}</h2>
        <div className="grid gap-4 lg:grid-cols-2">
          <label htmlFor="role-name" className="text-sm font-medium text-[#252525]">
            Role Name
            <input id="role-name" value={name} onChange={(event) => setName(event.target.value)}
              className={`${inputClass} read-only:bg-[#F3F0E7]`} readOnly={isSystem} required />
          </label>
          <label htmlFor="role-description" className="text-sm font-medium text-[#252525]">
            Description
            <textarea id="role-description" value={description} onChange={(event) => setDescription(event.target.value)}
              rows={2} className={`${inputClass} resize-y`} />
          </label>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-[#252525]">Permissions</h3>
          <RolePermissions permissions={permissions} onChange={(key, checked) => {
            setPermissions((current) => ({ ...current, [key]: checked }));
          }} />
        </div>
      </fieldset>

      <div className="flex justify-end gap-3 border-t border-[#E4E0D8] bg-[#F3F0E7] px-5 py-4">
        <button type="button" onClick={onCancel} disabled={saving}
          className="rounded-lg border border-[#E4E0D8] bg-[#FFFEFA] px-4 py-2 text-sm text-[#252525] enabled:hover:bg-white disabled:opacity-50">
          Cancel
        </button>
        <button type="submit" disabled={saving || !name.trim()}
          className="rounded-lg bg-[#24231F] px-4 py-2 text-sm font-medium text-white enabled:hover:bg-[#302F2D] disabled:opacity-50">
          {saving ? "Saving..." : "Save Role"}
        </button>
      </div>
    </form>
  );
}
