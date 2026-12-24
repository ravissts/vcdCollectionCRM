import { useCallback, useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { useTranslation } from "react-i18next";
import { deleteNotification, getNotifications, readAllNotifications, readNotification } from "../../services/notificationService";
import { leadValueLabel } from "../leads/leadDisplay";

const notificationTitles = { "New Lead Created": "leadCreated", "Lead Assigned": "leadAssigned", "Lead Reassigned": "leadReassigned", "Lead Status Changed": "leadStatus", "Quotation Submitted": "quotationSubmitted", "Quotation Approved": "quotationApproved", "Quotation Rejected": "quotationRejected", "Follow-up Reminder": "followUpReminder", "New User Created": "userCreated", "Password assistance requested": "passwordAssistance" };

export function notificationText(item, t) {
  const key = notificationTitles[item.title];
  if (!key) return { title: item.title, message: item.message };
  const patterns = {
    leadCreated: /^New lead ([\s\S]*) created\.$/,
    leadAssigned: /^Lead ([\s\S]*) assigned\.$/,
    leadReassigned: /^Lead ([\s\S]*) reassigned\.$/,
    leadStatus: /^Lead ([\s\S]*) status changed to ([\s\S]*)\.$/,
    quotationSubmitted: /^Quotation ([\s\S]*) submitted\.$/,
    quotationApproved: /^Quotation ([\s\S]*) approved\.$/,
    quotationRejected: /^Quotation rejected: ([\s\S]*)$/,
    followUpReminder: /^Follow-up due for ([\s\S]*)\.$/,
    userCreated: /^User ([\s\S]*) created\.$/,
    passwordAssistance: /^Password assistance requested for ([\s\S]*)\.$/,
  };
  const match = typeof item.message === "string" && item.message.match(patterns[key]);
  const group = ["userCreated", "passwordAssistance"].includes(key) ? "notificationExtra" : "notificationText";
  return { title: t(`${group}.titles.${key}`), message: match ? t(`${group}.templates.${key}`, { value: match[1], status: match[2] ? leadValueLabel(t, "leadStatus", match[2]) : "" }) : item.message };
}

export default function NotificationBell({ onOpenRecord }) {
  const { t, i18n } = useTranslation();
  const [items, setItems] = useState([]);
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    const result = await getNotifications(unread);
    setItems(result.data || []); setCount(result.unreadCount || 0); setError("");
  }, [unread]);
  useEffect(() => {
    let active = true;
    const load = () => refresh().catch(() => { if (active) setError("Unable to load notifications."); });
    load();
    const timer = setInterval(load, 15000);
    return () => { active = false; clearInterval(timer); };
  }, [refresh]);
  async function run(action) {
    if (busy) return;
    setBusy(true);
    try { await action(); await refresh(); }
    catch (err) { setError(err.message === t("navigation.recordCannotOpen") ? "This record cannot be opened." : err.message || "Unable to update notification."); }
    finally { setBusy(false); }
  }
  return <div className="relative">
    <button type="button" aria-label={t("notificationUi.bell", { count })} aria-expanded={open} onClick={() => setOpen((value) => !value)} className="relative flex h-9 w-9 items-center justify-center rounded-lg text-[#625F58] hover:bg-[#F3F0E7]">
      <Bell size={19} strokeWidth={1.8} />{count > 0 && <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-[#B99550] px-1 text-center text-[10px] text-white">{count > 99 ? "99+" : count}</span>}
    </button>
    {open && <section aria-label={t("navbar.notifications")} className="absolute right-0 z-50 mt-2 w-[min(90vw,380px)] rounded-xl border border-[#E4E0D8] bg-white p-3 shadow-xl max-md:fixed max-md:right-2 max-md:top-[72px]">
      <div className="flex items-center justify-between gap-2"><h2 className="font-semibold">{t("navbar.notifications")}</h2><button type="button" disabled={busy || !count} onClick={() => run(readAllNotifications)} className="text-xs text-[#80683D] disabled:opacity-50">{t("notificationUi.markAll")}</button></div>
      <div className="mt-3 flex gap-2 text-sm"><button type="button" aria-pressed={!unread} onClick={() => setUnread(false)} className={!unread ? "font-semibold" : "text-[#858078]"}>{t("notificationUi.all")}</button><button type="button" aria-pressed={unread} onClick={() => setUnread(true)} className={unread ? "font-semibold" : "text-[#858078]"}>{t("notificationUi.unread")}</button></div>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{t("notificationUi.messages", { returnObjects: true })?.[error] || t("notificationExtra.errors", { returnObjects: true })?.[error] || error}</p>}
      <ul className="mt-2 max-h-96 overflow-y-auto divide-y divide-[#E4E0D8]">{items.map((item) => <li key={item._id} className="py-3 text-sm">
        <button type="button" disabled={busy} className="w-full text-left" onClick={() => run(async () => { if (!item.readAt) await readNotification(item._id); await onOpenRecord(item); setOpen(false); })}>
          <span className="block font-semibold">{notificationText(item, t).title}{!item.readAt && <span className="ml-2 text-xs text-[#A1844B]">{t("notificationUi.unread")}</span>}</span>
          <span className="mt-1 block text-[#555149]">{notificationText(item, t).message}</span>
          <span className="mt-1 block text-xs text-[#858078]">{item.recordNumber && `${item.recordNumber} · `}{new Date(item.createdAt).toLocaleString(i18n.language)}</span>
        </button>
        <div className="mt-2 flex gap-3 text-xs">{!item.readAt && <button type="button" disabled={busy} onClick={() => run(() => readNotification(item._id))}>{t("notificationUi.markRead")}</button>}{item.readAt && <button type="button" disabled={busy} className="text-red-700" onClick={() => run(() => deleteNotification(item._id))}>{t("common.delete")}</button>}</div>
      </li>)}</ul>{!items.length && !error && <p className="py-4 text-sm text-[#858078]">{t("notificationUi.empty")}</p>}
    </section>}
  </div>;
}
