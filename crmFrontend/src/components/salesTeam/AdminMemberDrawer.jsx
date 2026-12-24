import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { getSingleUser } from "../../services/userService";
import { getAllLeads } from "../../services/leadService";

export function memberLeadData(leads, userId) {
  const assigned = leads.filter((lead) => String(lead.assignedSalesPerson?._id ?? lead.assignedSalesPerson ?? "") === String(userId));
  const counts = { Won: 0, Lost: 0, Pending: 0, Closed: 0 };
  for (const lead of assigned) if (Object.hasOwn(counts, lead.leadStatus)) counts[lead.leadStatus]++;
  return { assigned, counts };
}

export function MemberDrawerContent({ member, users, leads, onView, onEdit, onDelete }) {
  const { t } = useTranslation();
  const leaderId = member.teamLeader?._id ?? member.teamLeader;
  const leader = users.find((user) => String(user._id) === String(leaderId));
  const leaderName = member.teamLeader?.name || leader?.name || (leaderId ? t("teamUi.drawer.unavailable", { defaultValue: "Unavailable" }) : t("teamUi.Unassigned"));
  const { assigned, counts } = memberLeadData(leads, member._id);
  const fields = [["Employee Name", member.name], ["Email Address", member.email], ["Mobile Number", member.mobile], ["Department", member.department], ["Role", member.role ? t(`roles.${member.role}`, { defaultValue: member.role }) : ""], ["Status", t(member.isActive ? "teamUi.Active" : "teamUi.Inactive")]];
  return <>
    <section className="space-y-3"><h3 className="font-semibold text-[#252525]">{t("teamUi.drawer.basic", { defaultValue: "Basic Information" })}</h3><dl className="grid grid-cols-2 gap-4 text-sm">{fields.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs text-[#858078]">{t(`teamUi.${label}`)}</dt><dd className="mt-1 break-words text-[#252525]">{value || "—"}</dd></div>)}<div><dt className="text-xs text-[#858078]">{t("roles.Team Leader")}</dt><dd className="mt-1">{leaderName}</dd></div></dl></section>
    <section className="space-y-3"><h3 className="font-semibold text-[#252525]">{t("dashboardUi.assignedLeads")} <span className="text-sm text-[#858078]">({assigned.length})</span></h3>{assigned.length ? <ul className="divide-y divide-[#E4E0D8] rounded-lg border border-[#E4E0D8]">{assigned.map((lead) => <li key={lead._id} className="flex justify-between gap-3 px-3 py-2 text-sm"><span className="min-w-0 break-words"><span className="font-medium">{lead.leadNumber || "—"}</span> · {lead.customerName || "—"}</span><span className="shrink-0 text-[#858078]">{lead.leadStatus || "—"}</span></li>)}</ul> : <p className="text-sm text-[#858078]">{t("dashboardUi.noAssignedLeads")}</p>}</section>
    <section className="space-y-3"><h3 className="font-semibold text-[#252525]">{t("teamUi.drawer.performance", { defaultValue: "Lead Performance" })}</h3><dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">{Object.entries(counts).map(([status, count]) => <div key={status} className="rounded-lg bg-[#FAF9F6] p-3"><dt className="text-xs text-[#858078]">{t(`dashboardUi.chartLabels.${status}`, { defaultValue: status })}</dt><dd className="mt-1 text-lg font-semibold">{count}</dd></div>)}</dl></section>
    <div className="flex flex-wrap justify-end gap-2 border-t border-[#E4E0D8] pt-4"><button type="button" onClick={() => onView(member)} className="rounded-lg border border-[#E4E0D8] px-4 py-2 text-sm">{t("common.view")}</button>{onEdit && <button type="button" onClick={() => onEdit(member)} className="rounded-lg border border-[#E4E0D8] px-4 py-2 text-sm">{t("common.edit")}</button>}{onDelete && <button type="button" onClick={() => onDelete(member)} className="rounded-lg bg-[#24231F] px-4 py-2 text-sm text-white">{t("common.delete")}</button>}</div>
  </>;
}

export default function AdminMemberDrawer({ userId, users, onClose, onView, onEdit, onDelete }) {
  const { t } = useTranslation();
  const dialog = useRef(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    setData(null); setError(false);
    Promise.all([getSingleUser(userId), getAllLeads()]).then(([member, leads]) => {
      if (!member.data || !Array.isArray(leads.data)) throw new Error("Invalid member data");
      if (active) setData({ member: member.data, leads: leads.data });
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [userId]);
  useEffect(() => { const element = dialog.current; element.showModal(); return () => element.close(); }, []);
  return <dialog ref={dialog} aria-labelledby="member-drawer-title" onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }} className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-dvw max-w-xl border-l border-[#E4E0D8] bg-white p-0 shadow-2xl backdrop:bg-black/40">
    <div className="flex h-full flex-col"><header className="flex items-center justify-between gap-3 border-b border-[#E4E0D8] px-5 py-4"><h2 id="member-drawer-title" className="text-lg font-semibold">{t("teamUi.Team Member Details")}</h2><button type="button" onClick={onClose} aria-label={t("common.close")} className="rounded-md px-2 py-1 text-xl">×</button></header><div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5">{error ? <p role="alert" className="text-sm text-red-700">{t("teamUi.drawer.loadError", { defaultValue: "Unable to load team member details and assigned leads." })}</p> : !data ? <p role="status" className="text-sm text-[#858078]">{t("teamUi.drawer.loading", { defaultValue: "Loading team member details..." })}</p> : <MemberDrawerContent member={data.member} users={users} leads={data.leads} onView={onView} onEdit={onEdit} onDelete={onDelete} />}</div></div>
  </dialog>;
}
