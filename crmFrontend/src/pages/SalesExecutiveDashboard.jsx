
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getDashboardLeads as getAllLeads } from "../services/viewService";
import { countExecutiveLeads, executiveLeadPerformance } from "../components/dashboard/executiveLeadSummary";
import MyLeadStatusOverview from "../components/dashboard/MyLeadStatusOverview";

function SalesExecutiveDashboard({ user, onNavigate, onOpenLeads }) {
  const { t, i18n } = useTranslation();
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchDashboardLeads = async () => {
      try {
        const response = await getAllLeads();
        setLeads((response.data || []).filter((lead) => String(lead.assignedSalesPerson?._id ?? lead.assignedSalesPerson ?? "") === String(user?.id ?? "")));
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
  const cards = [
    { status: "All", title: "navigation.myLeads" },
    { status: "New", title: "dashboard.newLeads" },
    { status: "Pending", title: "dashboardUi.pendingLeads", fallback: "Pending Leads" },
    { status: "Won", title: "leads.won" },
    { status: "Lost", title: "leads.lost" },
    { status: "Closed", title: "dashboardUi.closedLeads", fallback: "Closed Leads" },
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

      <MyLeadStatusOverview leads={leads} loading={loading} error={error} />

      <section className="rounded-lg border border-[#E4E0D8] bg-white p-5" aria-labelledby="my-lead-performance-title">
        <h2 id="my-lead-performance-title" className="text-lg font-semibold text-[#252525]">{t("dashboardUi.myPerformance")}</h2>
        {error ? <p role="alert" className="mt-3 text-sm text-red-700">{t("dashboardUi.performanceError")}</p>
          : loading ? <p role="status" className="mt-3 text-sm text-[#858078]">{t("dashboardUi.performanceLoading")}</p>
          : <div className="mt-3 max-w-3xl">
            <div className="mb-2 flex items-center justify-between gap-3 text-sm text-[#555149]">
              <span>{number.format(counts.Won)} / {number.format(counts.All)} {t("dashboardUi.wonTotal")}</span>
              <span className="font-semibold tabular-nums text-[#252525]">{performance.toFixed(1)}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-[#EDEAE4]" role="progressbar" aria-label={t("dashboardUi.myPerformance")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Number(performance.toFixed(1))} aria-valuetext={t("dashboardUi.wonAssigned", { won: number.format(counts.Won), total: number.format(counts.All), percentage: performance.toFixed(1) })}>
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
