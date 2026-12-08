import { leadErrorLabel, leadLocale, leadValueLabel } from "./leadDisplay";
import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState } from "react";
import { getLeadAssignees } from "../../services/userService";

const inputClass = "mt-1 w-full rounded-lg border border-[#E4E0D8] bg-white px-3 py-2 text-sm text-[#252525] outline-none focus:border-[#B99550] disabled:opacity-60";

function BulkAssignLeadsModal({ count, onAssign, onClose }) {
  const { t, i18n } = useTranslation();
  const formattedCount = new Intl.NumberFormat(leadLocale(i18n)).format(count);
  const dialog = useRef(null);
  const directoryRequest = useRef(null);
  const [assignees, setAssignees] = useState(null);
  const [assigneeId, setAssigneeId] = useState("");
  const [directoryError, setDirectoryError] = useState("");
  const [assignmentError, setAssignmentError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    let active = true;
    directoryRequest.current ??= getLeadAssignees();
    directoryRequest.current
      .then(({ data }) => { if (active) setAssignees(data); })
      .catch(() => { if (active) setDirectoryError("leads.errors.team"); });
    return () => { active = false; };
  }, []);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!assigneeId || saving) return;
    setSaving(true);
    setAssignmentError("");
    try {
      await onAssign(assigneeId);
    } catch (error) {
      setAssignmentError({ message: error.message, fallback: "leads.errors.assign" });
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby="bulk-assignment-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onClose();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl border border-[#E4E0D8] bg-white p-0 shadow-xl backdrop:bg-black/40"
    >
      <form onSubmit={handleSubmit}>
        <div className="space-y-3 px-5 py-4">
          <div>
            <h2 id="bulk-assignment-title" className="text-base font-semibold text-[#252525]">{t("leads.assign")}</h2>
            <p className="mt-1 text-xs text-[#555149]">{t("leads.assignmentSelected", { count, formattedCount })}</p>
          </div>
          <div>
            <label htmlFor="bulk-assignee" className="block text-xs font-medium text-[#555149]">{t("leads.fields.assignedSalesPerson")}</label>
            <select id="bulk-assignee" className={inputClass} value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)} disabled={saving || !assignees?.length} required>
              <option value="">{t("leads.selectAssignee")}</option>
              {assignees?.map((user) => <option key={user._id} value={user._id}>{user.name} ({leadValueLabel(t, "role", user.role)})</option>)}
            </select>
          </div>
          {!assignees && !directoryError && <p role="status" className="text-xs text-[#555149]">{t("leads.loadingTeam")}</p>}
          {assignees?.length === 0 && (
            <p role="status" className="text-xs text-[#555149]">{t("leads.emptyTeam")}</p>
          )}
          {(directoryError || assignmentError) && <p role="alert" className="text-xs text-red-700">{directoryError ? t(directoryError) : leadErrorLabel(t, assignmentError)}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-[#E4E0D8] bg-[#FAF9F6] px-5 py-3">
          <button type="button" onClick={onClose} disabled={saving} className="rounded-lg border border-[#E4E0D8] px-3 py-2 text-sm text-[#555149] disabled:opacity-50">{t("common.cancel")}</button>
          <button type="submit" disabled={saving || !assigneeId} className="rounded-lg bg-[#24231F] px-3 py-2 text-sm font-medium text-white disabled:opacity-50">
            {t(saving ? "leads.assigning" : "leads.assign")}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export default BulkAssignLeadsModal;
