
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getAllLeads } from "../services/leadService";
import { countExecutiveLeads, executiveLeadPerformance } from "../components/dashboard/executiveLeadSummary";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

const statusColors = [
  { name: "Pending", color: "#B99550" },
  { name: "Won", color: "#72906A" },
  { name: "Lost", color: "#B7736B" },
  { name: "Closed", color: "#7189A0" },
];

function SalesExecutiveDashboard({ user, onNavigate, onOpenLeads }) {
  const { t, i18n } = useTranslation();
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchDashboardLeads = async () => {
      try {
        const response = await getAllLeads();
        setLeads(response.data || []);
      } catch {
        setError("dashboard.loadError");
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardLeads();
  }, []);

  const counts = countExecutiveLeads(leads);
  const performance = executiveLeadPerformance(counts);
  const number = new Intl.NumberFormat(i18n.language);
  const statusData = statusColors.map((status) => ({ ...status, value: counts[status.name] }));
  const statusTotal = statusData.reduce((sum, status) => sum + status.value, 0);
  const percentage = (value) => statusTotal ? `${(value / statusTotal * 100).toFixed(1)}%` : "0%";
  const cards = [
    { status: "All", title: "navigation.myLeads" },
    { status: "New", title: "dashboard.newLeads" },
    { status: "Pending", title: "dashboard.pendingLeads", fallback: "Pending Leads" },
    { status: "Won", title: "leads.won" },
    { status: "Lost", title: "leads.lost" },
    { status: "Closed", title: "dashboard.closedLeads", fallback: "Closed Leads" },
  ];

  return (
    <div className="space-y-5">
      {/* Dashboard Heading */}
      <div>
        <h1 className="text-xl font-semibold text-[#252525]">
          {t("dashboard.welcome", { name: user?.name || t("roles.Sales Executive") })}
        </h1>

        <p className="text-sm text-[#858078] mt-1">
          {t("dashboard.intro")}
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {t(error)}
        </div>
      )}

      {/* Dashboard Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {cards.map((card) => (
          <button key={card.status} type="button" onClick={() => onOpenLeads(card.status)} className="rounded-lg border border-[#E4E0D8] bg-white px-4 py-3 text-left transition-colors hover:border-[#B99550] focus-visible:outline-2 focus-visible:outline-[#B99550]">
            <span className="block text-xs text-[#858078]">{t(card.title, { defaultValue: card.fallback })}</span>
            <span className="mt-1 block text-xl font-semibold text-[#252525]">{loading ? "..." : error ? "?" : number.format(counts[card.status])}</span>
          </button>
        ))}
      </div>

      <section className="rounded-lg border border-[#E4E0D8] bg-white p-5" aria-labelledby="my-lead-status-title">
        <h2 id="my-lead-status-title" className="text-lg font-semibold text-[#252525]">My Lead Status Overview</h2>
        <p className="mt-1 text-xs text-[#858078]">Percentages are shares of the four displayed statuses.</p>
        {error ? <p role="alert" className="mt-4 text-sm text-red-700">Unable to load lead status overview.</p>
          : loading ? <p role="status" className="mt-4 text-sm text-[#858078]">Loading lead status overview...</p>
          : <div className="mt-4 grid items-center gap-4 md:grid-cols-2">
            <div className="relative h-64 min-w-0">
              {statusTotal > 0 ? <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={statusData} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="82%" paddingAngle={2}>
                    {statusData.map((status) => <Cell key={status.name} fill={status.color} />)}
                  </Pie>
                  <Tooltip formatter={(value) => `${number.format(value)} (${percentage(value)})`} />
                </PieChart>
              </ResponsiveContainer> : <p role="status" className="absolute bottom-1 inset-x-0 text-center text-sm text-[#858078]">No matching statuses to display.</p>}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-semibold text-[#252525]">{number.format(counts.All)}</span>
                <span className="text-xs text-[#858078]">Total My Leads</span>
              </div>
            </div>
            <ul aria-label="My lead status overview legend" className="space-y-2">
              {statusData.map((status) => <li key={status.name} className="flex items-center justify-between gap-3 text-sm text-[#555149]">
                <span className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-full" style={{ backgroundColor: status.color }} />{status.name}</span>
                <span className="font-medium tabular-nums">{number.format(status.value)} ({percentage(status.value)})</span>
              </li>)}
            </ul>
          </div>}
      </section>

      <section className="rounded-lg border border-[#E4E0D8] bg-white p-5" aria-labelledby="my-lead-performance-title">
        <h2 id="my-lead-performance-title" className="text-lg font-semibold text-[#252525]">My Lead Performance</h2>
        {error ? <p role="alert" className="mt-3 text-sm text-red-700">Unable to load lead performance.</p>
          : loading ? <p role="status" className="mt-3 text-sm text-[#858078]">Loading lead performance...</p>
          : <div className="mt-3 max-w-3xl">
            <div className="mb-2 flex items-center justify-between gap-3 text-sm text-[#555149]">
              <span>{number.format(counts.Won)} / {number.format(counts.All)} Won Leads / Total Leads</span>
              <span className="font-semibold tabular-nums text-[#252525]">{performance.toFixed(1)}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-[#EDEAE4]" role="progressbar" aria-label="My lead performance" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Number(performance.toFixed(1))} aria-valuetext={`${number.format(counts.Won)} won out of ${number.format(counts.All)} assigned leads, ${performance.toFixed(1)}%`}>
              <div className="h-full rounded-full bg-[#72906A]" style={{ width: `${performance}%` }} />
            </div>
          </div>}
      </section>

      {/* Quick Action */}
      <div className="bg-white border border-[#E4E0D8] rounded-lg p-4">
        <h3 className="text-sm font-semibold text-[#252525]">
          {t("dashboard.quickActions")}
        </h3>

        <p className="text-xs text-[#858078] mt-1">
          {t("dashboard.quickActionsDescription")}
        </p>

        <button
          type="button"
          onClick={() => onNavigate("Leads")}
          className="mt-4 rounded-md bg-[#24231F] px-4 py-2 text-xs font-medium text-white hover:bg-[#3A3934]"
        >
          {t("dashboard.goToMyLeads")}
        </button>
      </div>
    </div>
  );
}

export default SalesExecutiveDashboard;
