import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { getSalespersonReportDetail } from "../../services/viewService";
import { pendingStatuses } from "./salespersonReport";

export function reportCounts(leads) {
  const counts = { assigned: leads.length, won: 0, lost: 0, pending: 0, closed: 0 };
  for (const lead of leads) {
    if (lead.leadStatus === "Won") counts.won++;
    else if (lead.leadStatus === "Lost") counts.lost++;
    else if (lead.leadStatus === "Closed") counts.closed++;
    else if (pendingStatuses.has(lead.leadStatus)) counts.pending++;
  }
  return counts;
}

export function SalespersonReportContent({ member, leads }) {
  const { t, i18n } = useTranslation();
  const date = (value) => { const parsed = value && new Date(value); return parsed && !Number.isNaN(parsed.getTime()) ? parsed.toLocaleDateString(i18n.resolvedLanguage || "en") : "—"; };
  const fields = [["teamUi.Employee Name", member.name], ["teamUi.Email Address", member.email], ["teamUi.Mobile Number", member.mobile], ["teamUi.Department", member.department], ["teamUi.Role", member.role ? t(`roles.${member.role}`, { defaultValue: member.role }) : ""]];
  const counts = reportCounts(leads);
  return <>
    <dl className="grid grid-cols-2 gap-4 text-sm">{fields.map(([label, value]) => <div key={label}><dt className="text-[#858078]">{t(label)}</dt><dd className="break-words">{value || "—"}</dd></div>)}</dl>
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">{Object.entries(counts).map(([key, count]) => <div key={key} className="rounded-lg bg-[#FAF9F6] p-3"><dt className="text-xs text-[#858078]">{key === "closed" ? t("dashboardUi.chartLabels.Closed") : t(`reports.${key}`)}</dt><dd className="text-lg font-semibold">{count}</dd></div>)}</dl>
    <section><h3 className="mb-3 font-semibold">{t("dashboardUi.assignedLeads")}</h3>{leads.length ? <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-[#F3F0E7]"><tr>{[t("leads.fields.leadNumber"), t("leads.fields.customerName"), t("leads.fields.mobileNumber"), t("leads.fields.leadStatus"), t("reports.assignmentDate", { defaultValue: "Assignment Date" }), t("leads.fields.expectedStartDate")].map((label) => <th scope="col" key={label} className="p-2">{label}</th>)}</tr></thead><tbody className="divide-y divide-[#E4E0D8]">{leads.map((lead) => <tr key={lead._id}>{[lead.leadNumber, lead.customerName, lead.mobileNumber, lead.leadStatus, date(lead.assignmentDate), date(lead.expectedStartDate)].map((value, index) => <td key={index} className="p-2">{value || "—"}</td>)}</tr>)}</tbody></table></div> : <p className="text-sm text-[#858078]">{t("dashboardUi.noAssignedLeads")}</p>}</section>
  </>;
}

export default function SalespersonReportDrawer({ userId, onClose }) {
  const { t } = useTranslation();
  const dialog = useRef(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setData(null); setError(false);
    getSalespersonReportDetail(userId, controller.signal).then(({ data: result }) => {
      if (!result?.member || String(result.member._id) !== String(userId) || !Array.isArray(result.leads)) throw new Error("Invalid report details");
      if (!controller.signal.aborted) setData(result);
    }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [userId]);
  useEffect(() => { const element = dialog.current; element.showModal(); return () => element.close(); }, []);
  return <dialog ref={dialog} aria-labelledby="salesperson-report-title" onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }} className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-dvw max-w-4xl border-l border-[#E4E0D8] bg-white p-0 shadow-2xl backdrop:bg-black/40"><div className="flex h-full flex-col"><header className="flex items-center justify-between border-b border-[#E4E0D8] px-5 py-4"><h2 id="salesperson-report-title" className="text-lg font-semibold">{t("reports.detailTitle", { defaultValue: "Salesperson Report Details" })}</h2><button type="button" onClick={onClose} aria-label={t("common.close")} className="rounded-md px-2 py-1 text-xl">×</button></header><div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5">{error ? <p role="alert" className="text-red-700">{t("reports.loadError")}</p> : !data ? <p role="status">{t("reports.loading")}</p> : <SalespersonReportContent member={data.member} leads={data.leads} />}</div></div></dialog>;
}
