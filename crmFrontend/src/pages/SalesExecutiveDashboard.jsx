
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getAllLeads } from "../services/leadService";

function SalesExecutiveDashboard({ user, onNavigate }) {
  const { t } = useTranslation();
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

  const newLeads = leads.filter(
    (lead) => lead.leadStatus === "New"
  ).length;

  const wonLeads = leads.filter(
    (lead) => ["Won", "Converted"].includes(lead.leadStatus)
  ).length;

  const lostLeads = leads.filter(
    (lead) => lead.leadStatus === "Lost"
  ).length;

  const cards = [
    {
      title: "navigation.myLeads",
      value: leads.length,
      description: "dashboard.assignedLeads",
      action: true,
    },
    {
      title: "dashboard.newLeads",
      value: newLeads,
      description: "dashboard.recentlyAssigned",
    },
    {
      title: "dashboard.todaysFollowUps",
      value: "—",
      description: "dashboard.followUpsComingSoon",
      comingSoon: true,
    },
    {
      title: "dashboard.upcomingFollowUps",
      value: "—",
      description: "dashboard.followUpsComingSoon",
      comingSoon: true,
    },
    {
      title: "dashboard.pendingQuotations",
      value: "—",
      description: "dashboard.quotationsComingSoon",
      comingSoon: true,
    },
    {
      title: "dashboard.approvedQuotations",
      value: "—",
      description: "dashboard.quotationsComingSoon",
      comingSoon: true,
    },
    {
      title: "dashboard.wonLostLeads",
      value: `${wonLeads} / ${lostLeads}`,
      description: "dashboard.conversionSummary",
    },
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
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {cards.map((card) => (
          <div
            key={card.title}
            className="bg-white border border-[#E4E0D8] rounded-lg p-4"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-medium text-[#555149]">
                {t(card.title)}
              </p>

              {card.comingSoon && (
                <span className="text-[10px] rounded-full bg-[#F3F0E7] px-2 py-1 text-[#858078] whitespace-nowrap">
                  {t("dashboard.comingSoon")}
                </span>
              )}
            </div>

            <h2 className="text-2xl font-semibold text-[#252525] mt-3">
              {loading ? "..." : card.value}
            </h2>

            <p className="text-xs text-[#858078] mt-1">
              {t(card.description)}
            </p>

            {card.action && (
              <button
                type="button"
                onClick={() => onNavigate("Leads")}
                className="mt-3 text-xs font-medium text-[#A1844B] hover:text-[#80683D]"
              >
                {t("dashboard.viewMyLeads")}
              </button>
            )}
          </div>
        ))}
      </div>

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
