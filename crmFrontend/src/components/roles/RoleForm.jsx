import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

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
const systemDescriptions = new Set([
  "Full access to CRM modules and administration.",
  "Oversees team leads, quotation reviews, and sales performance.",
  "Manages assigned leads and customer follow-ups.",
]);

function focusHeading(heading) {
  heading?.focus();
}

function RolePermissions({ permissions, onChange }) {
  const { t } = useTranslation();
  const labels = t("roleUi.permissionLabels", { returnObjects: true, nsSeparator: false });
  const groupLabels = t("roleUi.groups", { returnObjects: true });
  const otherPermissions = Object.keys(permissions)
    .filter((key) => !knownPermissions.has(key))
    .sort()
    .map((key) => [key, key]);
  const groups = otherPermissions.length ? [...permissionGroups, ["Other permissions", otherPermissions]] : permissionGroups;

  return (
    <div className="gap-3 lg:columns-2 xl:columns-3">
      {groups.map(([group, entries]) => (
        <fieldset key={group} className="mb-3 min-w-0 break-inside-avoid rounded-lg border border-[#E4E0D8] px-3 pb-3 pt-1">
          <legend className="px-1 text-sm font-semibold text-[#252525]">{groupLabels[group] || group}</legend>
          <div className="grid gap-2">
            {entries.map(([key, label]) => (
              <label key={key} className="flex items-start gap-2 break-words text-sm text-[#555149]">
                <input type="checkbox" name={key} checked={permissions[key] === true}
                  onChange={onChange ? (event) => onChange(key, event.target.checked) : undefined}
                  disabled={!onChange} className="mt-0.5 size-4 shrink-0 accent-[#B99550]" />
                {labels[key] || label}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}

export function RoleDetails({ role, onBack }) {
  const { t } = useTranslation();
  return (
    <section className="overflow-hidden rounded-xl border border-[#E4E0D8] bg-[#FFFEFA]">
      <div className="space-y-5 px-5 py-5">
        <h2 tabIndex={-1} ref={focusHeading} className="text-lg font-semibold text-[#252525]">{role.isSystem ? t(`roles.${role.name}`, { defaultValue: role.name }) : role.name}</h2>
        <dl className="grid gap-4 text-sm text-[#555149] sm:grid-cols-2">
          <div>
            <dt className="font-semibold text-[#252525]">{t("roleUi.Role Type")}</dt>
            <dd>{t(role.isSystem ? "roleUi.System" : "roleUi.Custom")}</dd>
          </div>
          <div>
            <dt className="font-semibold text-[#252525]">{t("teamUi.Status")}</dt>
            <dd>{t(role.isActive ? "teamUi.Active" : "teamUi.Inactive")}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="font-semibold text-[#252525]">{t("roleUi.Description")}</dt>
            <dd className="whitespace-pre-wrap break-words">{role.isSystem && systemDescriptions.has(role.description) ? t("roleUi.systemDescriptions", { returnObjects: true })[role.description] : role.description || "—"}</dd>
          </div>
        </dl>
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-[#252525]">{t("roleUi.Permissions")}</h3>
          <RolePermissions permissions={role.permissions ?? {}} />
        </div>
      </div>
      <div className="flex justify-end border-t border-[#E4E0D8] bg-[#F3F0E7] px-5 py-4">
        <button type="button" onClick={onBack}
          className="rounded-lg border border-[#E4E0D8] bg-[#FFFEFA] px-4 py-2 text-sm text-[#252525] hover:bg-white">
          {t("roleUi.Back to Roles")}
        </button>
      </div>
    </section>
  );
}

export default function RoleForm({ role, onSave, onCancel, saving }) {
  const { t } = useTranslation();
  const formRef = useRef(null);
  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [permissions, setPermissions] = useState(() => ({ ...role?.permissions }));
  const isSystem = Boolean(role?.isSystem);

  useEffect(() => {
    const field = formRef.current?.elements.namedItem("role-name");
    if (field?.validity.customError) field.setCustomValidity(t("teamUi.validation.required"));
  }, [t]);

  function handleSubmit(event) {
    event.preventDefault();
    if (saving || !name.trim()) return;
    const changes = { description: description.trim(), permissions };
    if (!isSystem) changes.name = name.trim();
    onSave(changes);
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} onInvalid={(event) => { if (event.target.validity.valueMissing) event.target.setCustomValidity(t("teamUi.validation.required")); }} onInput={(event) => event.target.setCustomValidity?.("")} className="overflow-hidden rounded-xl border border-[#E4E0D8] bg-[#FFFEFA]">
      <fieldset disabled={saving} className="space-y-5 px-5 py-5">
        <h2 tabIndex={-1} ref={focusHeading} className="text-lg font-semibold text-[#252525]">{t(role ? "roleUi.Edit Role" : "roleUi.Add New Role")}</h2>
        <div className="grid gap-4 lg:grid-cols-2">
          <label htmlFor="role-name" className="text-sm font-medium text-[#252525]">
            {t("roleUi.Role Name")}
            <input id="role-name" value={isSystem ? t(`roles.${name}`, { defaultValue: name }) : name} onChange={(event) => setName(event.target.value)}
              className={`${inputClass} read-only:bg-[#F3F0E7]`} readOnly={isSystem} required />
          </label>
          <label htmlFor="role-description" className="text-sm font-medium text-[#252525]">
            {t("roleUi.Description")}
            <textarea id="role-description" value={description} onChange={(event) => setDescription(event.target.value)}
              rows={2} className={`${inputClass} resize-y`} />
          </label>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-[#252525]">{t("roleUi.Permissions")}</h3>
          <RolePermissions permissions={permissions} onChange={(key, checked) => {
            setPermissions((current) => ({ ...current, [key]: checked }));
          }} />
        </div>
      </fieldset>

      <div className="flex justify-end gap-3 border-t border-[#E4E0D8] bg-[#F3F0E7] px-5 py-4">
        <button type="button" onClick={onCancel} disabled={saving}
          className="rounded-lg border border-[#E4E0D8] bg-[#FFFEFA] px-4 py-2 text-sm text-[#252525] enabled:hover:bg-white disabled:opacity-50">
          {t("common.cancel")}
        </button>
        <button type="submit" disabled={saving || !name.trim()}
          className="rounded-lg bg-[#24231F] px-4 py-2 text-sm font-medium text-white enabled:hover:bg-[#302F2D] disabled:opacity-50">
          {saving ? t("common.saving") : t("roleUi.Save Role")}
        </button>
      </div>
    </form>
  );
}
