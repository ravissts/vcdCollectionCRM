import { useTranslation } from "react-i18next";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { countExecutiveLeads } from "./executiveLeadSummary";

const statusColors = [
  { name: "New", color: "#8A78A8" },
  { name: "Pending", color: "#B99550" },
  { name: "Won", color: "#72906A" },
  { name: "Lost", color: "#B7736B" },
  { name: "Closed", color: "#7189A0" },
];

export function myLeadStatusData(leads) {
  const counts = countExecutiveLeads(leads);
  const data = statusColors.map((status) => ({ ...status, value: counts[status.name] }));
  const other = counts.All - data.reduce((sum, status) => sum + status.value, 0);
  if (other) data.push({ name: "Other", color: "#858078", value: other });
  return data;
}

export function statusPercentage(value, total) {
  return total ? `${(value / total * 100).toFixed(1)}%` : "0%";
}

export default function MyLeadStatusOverview({ leads, loading, error }) {
  const { t, i18n } = useTranslation();
  const number = new Intl.NumberFormat(i18n.language);
  const statusData = myLeadStatusData(leads);
  const statusTotal = leads.length;
  const percentage = (value) => statusPercentage(value, statusTotal);
  return (
      <section className="rounded-lg border border-[#E4E0D8] bg-white p-5" aria-labelledby="my-lead-status-title">
        <h2 id="my-lead-status-title" className="text-lg font-semibold text-[#252525]">{t("dashboardUi.myStatusOverview")}</h2>
        <p className="mt-1 text-xs text-[#858078]">{t("dashboardUi.myStatusExplanation")}</p>
        {error ? <p role="alert" className="mt-4 text-sm text-red-700">{t("dashboardUi.statusError")}</p>
          : loading ? <p role="status" className="mt-4 text-sm text-[#858078]">{t("dashboardUi.statusLoading")}</p>
          : <div className="mt-4 grid items-center gap-4 md:grid-cols-2">
            <div className="relative h-64 min-w-0">
              {statusTotal > 0 ? <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={statusData} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="82%" paddingAngle={2}>
                    {statusData.map((status) => <Cell key={status.name} fill={status.color} />)}
                  </Pie>
                  <Tooltip formatter={(value, name) => [`${number.format(value)} (${percentage(value)})`, t(`dashboardUi.chartLabels.${name}`, { defaultValue: name })]} />
                </PieChart>
              </ResponsiveContainer> : <p role="status" className="absolute bottom-1 inset-x-0 text-center text-sm text-[#858078]">{t("dashboardUi.noMatchingStatuses")}</p>}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-semibold text-[#252525]">{number.format(statusTotal)}</span>
                <span className="text-xs text-[#858078]">{t("dashboardUi.totalMyLeads")}</span>
              </div>
            </div>
            <ul aria-label={t("dashboardUi.myStatusLegend")} className="space-y-2">
              {statusData.map((status) => <li key={status.name} className="flex items-center justify-between gap-3 text-sm text-[#555149]">
                <span className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-full" style={{ backgroundColor: status.color }} />{t(`dashboardUi.chartLabels.${status.name}`)}</span>
                <span className="font-medium tabular-nums">{number.format(status.value)} ({percentage(status.value)})</span>
              </li>)}
            </ul>
          </div>}
      </section>

  );
}
