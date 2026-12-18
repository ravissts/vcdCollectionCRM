import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { followUpMessage, followUpStatus, followUpType } from "../followups/followUpUi";
import { leadDate, leadLocale } from "./leadDisplay";
import FollowUpForm from "../followups/FollowUpForm";
import { createFollowUp, getAllFollowUps, updateFollowUp } from "../../services/followUpService";

const primary = "rounded-lg bg-[#24231F] px-4 py-2 text-sm font-medium text-white hover:bg-[#302F2D] disabled:opacity-50";

export default function LeadFollowUps({ lead, user, canManage, scopedItems, access }) {
  const { t, i18n } = useTranslation();
  const [items, setItems] = useState(null);
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!access?.view) { setItems(null); return undefined; }
    if (Array.isArray(scopedItems)) { setItems(scopedItems); setError(""); return undefined; }
    let active = true;
    getAllFollowUps().then(({ data }) => {
      if (!Array.isArray(data)) throw new Error("Invalid follow-up data");
      if (active) setItems(data.filter((item) => String(item.leadId?._id || item.leadId) === String(lead._id)));
    }).catch((err) => { if (active) setError(err.message || "Unable to load follow-ups."); });
    return () => { active = false; };
  }, [lead._id, reload, scopedItems, access?.view]);

  async function save(data) {
    if (saving || !canManage || !(editing ? access?.update : access?.create)) return;
    setSaving(true); setError(""); setNotice("");
    try {
      if (editing) await updateFollowUp(editing._id, data);
      else await createFollowUp(data);
      setShowForm(false); setEditing(null); setNotice("Follow-up saved."); setReload((value) => value + 1);
    } catch (err) { setError(err.message || "Unable to save follow-up."); }
    finally { setSaving(false); }
  }

  return <div className="space-y-3">
    {error && <p role="alert" className="text-sm text-red-700">{followUpMessage(t, error)}</p>}
    {notice && <p role="status" className="text-sm text-[#555149]">{followUpMessage(t, notice)}</p>}
    {showForm && canManage && (editing ? access?.update : access?.create) ? <FollowUpForm key={editing?._id || "new"} fixedLead={lead} followUp={editing} canScheduleSiteVisit={access?.scheduleSiteVisit === true} onSubmit={save} onCancel={() => { setShowForm(false); setEditing(null); }} saving={saving} /> : <>
      <div className="flex justify-between gap-3"><h3 className="font-semibold">{t("navigation.followUps")}</h3>{canManage && access?.create && <button type="button" className={primary} onClick={() => { setEditing(null); setShowForm(true); }}>{t("followUpUi.addLead")}</button>}</div>
      {access?.view && (!items ? !error && <p role="status" className="text-sm text-[#858078]">{t("followUpUi.loading")}</p> : !items.length ? <p className="text-sm text-[#858078]">{t("followUpUi.emptyLead")}</p> : <ul className="space-y-2">{items.map((item) => {
        const creator = item.createdBy?._id || item.createdBy;
        const own = String(creator) === String(user.id || user._id);
        const canEditFollowUp = canManage && access?.update && (user.role === "Admin" || own);
        return <li key={item._id} className="rounded-lg border border-[#E4E0D8] p-3 text-sm">
          <p className="font-medium">{leadDate(item.followUpDate, leadLocale(i18n))} {item.followUpTime} · {followUpType(t, item.followUpType)}</p>
          <p className="text-[#858078]">{t("followUpUi.statusLabel")}: {followUpStatus(t, item.status)}</p>
          <p className="whitespace-pre-wrap break-words">{item.discussionNotes}</p>
          {canEditFollowUp ? <button type="button" className="mt-2 text-[#80683D] underline" onClick={() => { setEditing(item); setShowForm(true); }}>{t("followUpUi.edit")}</button> : canManage ? <p className="mt-2 text-xs text-[#858078]">{t("followUpUi.onlyCreator")}</p> : null}
        </li>;
      })}</ul>)}
    </>}
  </div>;
}

