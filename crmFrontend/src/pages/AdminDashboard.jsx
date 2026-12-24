import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getDashboardLeads as getAllLeads, getDashboardQuotations as getAllQuotations, getDashboardUsers as getAllUsers } from "../services/viewService";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { countLeadOverview, countLeadStatusChart, countLeadSources, countSalespersonWins } from "../components/dashboard/leadOverview";
import { chartCategories } from "../components/dashboard/chartColors";

const cards = [
  { status: "All", label: "leads.total" },
  { status: "New", label: "dashboard.newLeads" },
  { status: "Pending", label: "dashboardUi.pendingLeads", fallback: "Pending Leads" },
  { status: "Won", label: "leads.won" },
  { status: "Lost", label: "leads.lost" },
];

export default function AdminDashboard({ onOpenLeads }) {
  const { t, i18n } = useTranslation();
  const [leads, setLeads] = useState(null);
  const [error, setError] = useState(false);
  const [quotationTotal, setQuotationTotal] = useState(null);
  const [quotationError, setQuotationError] = useState(false);
  const [users, setUsers] = useState(null);
  const [usersError, setUsersError] = useState(false);

  useEffect(() => {
    let active = true;
    getAllLeads().then((response) => { if (active) setLeads(response.data || []); })
      .catch(() => { if (active) setError(true); });
    getAllUsers().then((response) => {
      if (!Array.isArray(response.data)) throw new Error("Invalid user data");
      if (active) setUsers(response.data);
    }).catch(() => { if (active) setUsersError(true); });
    getAllQuotations().then((response) => {
      if (!Number.isSafeInteger(response.totalQuotations) || response.totalQuotations < 0) throw new Error("Invalid quotation total");
      if (active) setQuotationTotal(response.totalQuotations);
    }).catch(() => { if (active) setQuotationError(true); });
    return () => { active = false; };
  }, []);

  const counts = leads ? countLeadOverview(leads) : null;
  const number = new Intl.NumberFormat(i18n.language);
  const chartCounts = leads && quotationTotal !== null ? countLeadStatusChart(leads, quotationTotal) : null;
  const chartData = chartCounts ? chartCategories.filter((category) => category.name !== "Contacted").map((category) => ({ ...category, value: chartCounts[category.name] })) : [];
  const chartTotal = chartData.reduce((sum, category) => sum + category.value, 0);
  const percentage = (value) => chartTotal ? `${(value / chartTotal * 100).toFixed(1)}%` : "0%";
  return (
    <section className="space-y-4" aria-label={t("dashboardUi.leadOverview")}>
      <h1 className="text-xl font-semibold text-[#252525]">{t("dashboardUi.leadOverview")}</h1>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{t("dashboard.loadError")}</p>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {cards.map(({ status, label, fallback }) => (
          <button key={status} type="button" onClick={() => onOpenLeads(status)} className="rounded-lg border border-[#E4E0D8] bg-white px-4 py-3 text-left transition-colors hover:border-[#B99550] focus-visible:outline-2 focus-visible:outline-[#B99550]">
            <span className="block text-xs text-[#858078]">{t(label, { defaultValue: fallback })}</span>
            <span className="mt-1 block text-xl font-semibold text-[#252525]">{counts ? number.format(counts[status]) : error ? "—" : "..."}</span>
          </button>
        ))}
      </div>
      <section className="rounded-lg border border-[#E4E0D8] bg-white p-5" aria-labelledby="lead-status-chart-title">
        <h2 id="lead-status-chart-title" className="text-lg font-semibold text-[#252525]">{t("dashboardUi.leadStatusOverview")}</h2>
        <p className="mt-1 text-xs text-[#858078]">{t("dashboardUi.statusExplanation")}</p>
        {error || quotationError ? (
          <p role="alert" className="mt-4 text-sm text-red-700">{t("dashboardUi.statusError")}</p>
        ) : !leads || quotationTotal === null ? (
          <p role="status" className="mt-4 text-sm text-[#858078]">{t("dashboardUi.statusLoading")}</p>
        ) : !chartTotal ? (
          <p role="status" className="mt-4 text-sm text-[#858078]">{t("dashboardUi.statusEmpty")}</p>
        ) : (
          <div className="mt-4 grid items-center gap-4 md:grid-cols-2">
            <div className="h-64 min-w-0" aria-hidden="true">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={chartData} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="82%" paddingAngle={2}>
                    {chartData.map((category) => <Cell key={category.name} fill={category.color} />)}
                  </Pie>
                  <Tooltip formatter={(value, name) => [`${number.format(value)} (${percentage(value)})`, t(`dashboardUi.chartLabels.${name}`, { defaultValue: name })]} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul aria-label={t("dashboardUi.statusLegend")} className="space-y-2">
              {chartData.map((category) => (
                <li key={category.name} className="flex items-center justify-between gap-3 text-sm text-[#555149]">
                  <span className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-full" style={{ backgroundColor: category.color }} />{t(`dashboardUi.chartLabels.${category.name}`)}</span>
                  <span className="font-medium tabular-nums">{number.format(category.value)} ({percentage(category.value)})</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
      <LeadSourcePerformance leads={leads} error={error} number={number} />
      <SalespersonPerformance leads={leads} users={users} error={error || usersError} number={number} />
    </section>
  );
}

const sourceColors = ["#B99550", "#7189A0", "#758D85", "#B7736B", "#8B785A", "#72906A", "#A58AB2", "#D3A67C"];

function LeadSourcePerformance({ leads, error, number }) {
  const { t } = useTranslation();
  const sources = leads ? countLeadSources(leads) : [];
  const total = leads?.length || 0;
  const percent = (value) => `${(value / total * 100).toFixed(1)}%`;

  return (
    <section className="rounded-lg border border-[#E4E0D8] bg-white p-5" aria-labelledby="lead-source-title">
      <h2 id="lead-source-title" className="text-lg font-semibold text-[#252525]">{t("dashboardUi.sourcePerformance")}</h2>
      {error ? <p role="alert" className="mt-4 text-sm text-red-700">{t("dashboardUi.sourceError")}</p>
        : !leads ? <p role="status" className="mt-4 text-sm text-[#858078]">{t("dashboardUi.sourceLoading")}</p>
        : !total ? <p role="status" className="mt-4 text-sm text-[#858078]">{t("dashboardUi.noLeads")}</p>
        : <div className="mt-4 grid items-center gap-6 lg:grid-cols-2">
          <div className="relative h-64 min-w-0 sm:h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={sources} dataKey="value" nameKey="name" innerRadius="65%" outerRadius="84%" paddingAngle={sources.length > 1 ? 3 : 0} stroke="none">
                  {sources.map((source, index) => <Cell key={source.name} fill={sourceColors[index % sourceColors.length]} />)}
                </Pie>
                <Tooltip formatter={(value) => `${number.format(value)} (${percent(value)})`} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center" aria-hidden="true">
              <span className="text-2xl font-semibold text-[#252525]">{number.format(total)}</span>
              <span className="text-xs text-[#858078]">{t("leads.total")}</span>
            </div>
          </div>
          <ul aria-label={t("dashboardUi.sourceCounts")} className="grid gap-3 sm:grid-cols-2">
            {sources.map((source, index) => <li key={source.name} className="rounded-lg border border-[#E4E0D8] bg-[#FAF9F6] p-4">
              <div className="flex items-center gap-2 text-sm font-medium text-[#555149]"><span aria-hidden="true" className="size-3 shrink-0 rounded-full" style={{ backgroundColor: sourceColors[index % sourceColors.length] }} /><span className="break-words">{source.name}</span></div>
              <div className="mt-2 flex items-baseline justify-between gap-2"><span className="text-xl font-semibold text-[#252525]">{number.format(source.value)} <span className="text-xs font-normal text-[#858078]">{t("dashboardUi.leadsUnit")}</span></span><span className="text-sm font-medium text-[#858078]">{percent(source.value)}</span></div>
            </li>)}
          </ul>
        </div>}
    </section>
  );
}

function SalespersonPerformance({ leads, users, error, number }) {
  const { t } = useTranslation();
  const rows = leads && users ? countSalespersonWins(users, leads) : [];
  const maxPerformance = Math.max(0, ...rows.map((row) => row.performance));
  return (
    <section className="rounded-lg border border-[#E4E0D8] bg-white p-5" aria-labelledby="salesperson-performance-title">
      <h2 id="salesperson-performance-title" className="text-lg font-semibold text-[#252525]">{t("dashboardUi.salespersonPerformance")}</h2>
      {error ? <p role="alert" className="mt-4 text-sm text-red-700">{t("dashboardUi.salespersonError")}</p>
        : !leads || !users ? <p role="status" className="mt-4 text-sm text-[#858078]">{t("dashboardUi.salespersonLoading")}</p>
        : !rows.length ? <p role="status" className="mt-4 text-sm text-[#858078]">{t("dashboardUi.noSalespeople")}</p>
        : <ul className="mt-2 max-w-3xl" aria-label={t("dashboardUi.salespersonPerformance")}>
          {rows.map((row, index) => <li key={row.id} className="grid h-9 grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] items-center gap-3 text-sm">
            <span className="truncate font-medium text-[#555149]" title={row.name}>{row.name}</span>
            <div className="h-2 overflow-hidden rounded-full bg-[#EDEAE4]" role="progressbar" aria-label={t("dashboardUi.personPerformance", { name: row.name })} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Number(row.performance.toFixed(1))} aria-valuetext={t("dashboardUi.wonOfLeads", { won: row.won, total: row.total, percentage: row.performance.toFixed(1) })}>
              <div className="h-full rounded-full" style={{ width: `${maxPerformance ? row.performance / maxPerformance * 100 : 0}%`, backgroundColor: chartCategories[index % chartCategories.length].color }} />
            </div>
            <span className="shrink-0 font-semibold tabular-nums text-[#252525]">{row.performance.toFixed(1)}%</span>
          </li>)}
        </ul>}
    </section>
  );
}
