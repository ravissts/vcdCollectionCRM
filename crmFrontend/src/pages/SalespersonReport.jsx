import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getAllLeads } from "../services/leadService";
import { getAllUsers } from "../services/userService";
import { buildSalespersonReport } from "../components/reports/salespersonReport";

export default function SalespersonReport({ user }) {
  const { t } = useTranslation();
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let current = true;
    if (!["Admin", "Team Leader", "Sales Executive"].includes(user?.role)) return () => { current = false; };
    setReport(null); setError("");
    Promise.all([getAllLeads(), user.role === "Admin" ? getAllUsers() : Promise.resolve({ data: [user] })])
      .then(([leads, users]) => {
        if (!Array.isArray(users.data) || !Array.isArray(leads.data)) throw new Error("Invalid report data");
        if (current) setReport(buildSalespersonReport(users.data, leads.data));
      })
      .catch(() => { if (current) setError(t("reports.loadError")); });
    return () => { current = false; };
  }, [user, retry, t]);

  if (!["Admin", "Team Leader", "Sales Executive"].includes(user?.role)) return null;
  return <div className="space-y-4">
    <div><h1 className="text-xl font-semibold text-[#252525]">{t("reports.salespersonReport")}</h1><p className="mt-1 text-sm text-[#858078]">{t(user.role === "Admin" ? "reports.description" : "reports.ownDescription")}</p></div>
    {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error} <button type="button" className="underline" onClick={() => setRetry((value) => value + 1)}>{t("common.retry", { defaultValue: "Retry" })}</button></p> : !report ? <p role="status">{t("reports.loading")}</p> : <>
      {report.unclassified > 0 && <p role="status" className="text-sm text-[#858078]">{t("reports.unclassified", { count: report.unclassified })}</p>}
      <section className="overflow-x-auto rounded-xl border border-[#E4E0D8] bg-white"><table className="w-full min-w-[680px] text-left text-sm"><thead className="bg-[#F3F0E7]"><tr>{["serial", "name", "assigned", "won", "lost", "pending"].map((key) => <th scope="col" key={key} className="px-4 py-3 font-semibold text-[#555149]">{t(`reports.${key}`)}</th>)}</tr></thead><tbody className="divide-y divide-[#E4E0D8]">{report.rows.map((row, index) => <tr key={row.id}><td className="px-4 py-3">{index + 1}</td><td className="px-4 py-3 font-medium text-[#252525]">{row.name || "-"}</td><td className="px-4 py-3">{row.assigned}</td><td className="px-4 py-3">{row.won}</td><td className="px-4 py-3">{row.lost}</td><td className="px-4 py-3">{row.pending}</td></tr>)}</tbody></table>{!report.rows.length && <p className="p-5 text-sm text-[#858078]">{t("reports.empty")}</p>}</section>
    </>}
  </div>;
}
