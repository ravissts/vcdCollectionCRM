import { useCallback, useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { deleteNotification, getNotifications, readAllNotifications, readNotification } from "../../services/notificationService";

export default function NotificationBell({ onOpenRecord }) {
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
    catch (err) { setError(err.message || "Unable to update notification."); }
    finally { setBusy(false); }
  }
  return <div className="relative">
    <button type="button" aria-label={`Notifications, ${count} unread`} aria-expanded={open} onClick={() => setOpen((value) => !value)} className="relative flex h-9 w-9 items-center justify-center rounded-lg text-[#625F58] hover:bg-[#F3F0E7]">
      <Bell size={19} strokeWidth={1.8} />{count > 0 && <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-[#B99550] px-1 text-center text-[10px] text-white">{count > 99 ? "99+" : count}</span>}
    </button>
    {open && <section aria-label="Notifications" className="absolute right-0 z-50 mt-2 w-[min(90vw,380px)] rounded-xl border border-[#E4E0D8] bg-white p-3 shadow-xl">
      <div className="flex items-center justify-between gap-2"><h2 className="font-semibold">Notifications</h2><button type="button" disabled={busy || !count} onClick={() => run(readAllNotifications)} className="text-xs text-[#80683D] disabled:opacity-50">Mark all as read</button></div>
      <div className="mt-3 flex gap-2 text-sm"><button type="button" aria-pressed={!unread} onClick={() => setUnread(false)} className={!unread ? "font-semibold" : "text-[#858078]"}>All</button><button type="button" aria-pressed={unread} onClick={() => setUnread(true)} className={unread ? "font-semibold" : "text-[#858078]"}>Unread</button></div>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      <ul className="mt-2 max-h-96 overflow-y-auto divide-y divide-[#E4E0D8]">{items.map((item) => <li key={item._id} className="py-3 text-sm">
        <button type="button" disabled={busy} className="w-full text-left" onClick={() => run(async () => { if (!item.readAt) await readNotification(item._id); await onOpenRecord(item); setOpen(false); })}>
          <span className="block font-semibold">{item.title}{!item.readAt && <span className="ml-2 text-xs text-[#A1844B]">Unread</span>}</span>
          <span className="mt-1 block text-[#555149]">{item.message}</span>
          <span className="mt-1 block text-xs text-[#858078]">{item.recordNumber && `${item.recordNumber} · `}{new Date(item.createdAt).toLocaleString()}</span>
        </button>
        <div className="mt-2 flex gap-3 text-xs">{!item.readAt && <button type="button" disabled={busy} onClick={() => run(() => readNotification(item._id))}>Mark as read</button>}{item.readAt && <button type="button" disabled={busy} className="text-red-700" onClick={() => run(() => deleteNotification(item._id))}>Delete</button>}</div>
      </li>)}</ul>{!items.length && !error && <p className="py-4 text-sm text-[#858078]">No notifications.</p>}
    </section>}
  </div>;
}
