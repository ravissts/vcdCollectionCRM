
import { useEffect, useState } from "react";
import { getAllLeads } from "../services/leadService";

function SalesExecutiveDashboard({ user, onNavigate }) {
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchDashboardLeads = async () => {
      try {
        const response = await getAllLeads();
        setLeads(response.data || []);
      } catch (err) {
        setError(err.message || "Unable to load dashboard");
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
      title: "My Leads",
      value: leads.length,
      description: "All assigned leads",
      action: true,
    },
    {
      title: "New Leads",
      value: newLeads,
      description: "Recently assigned leads",
    },
    {
      title: "Today's Follow-ups",
      value: "—",
      description: "Follow-up module coming soon",
      comingSoon: true,
    },
    {
      title: "Upcoming Follow-ups",
      value: "—",
      description: "Follow-up module coming soon",
      comingSoon: true,
    },
    {
      title: "Pending Quotations",
      value: "—",
      description: "Quotation module coming soon",
      comingSoon: true,
    },
    {
      title: "Approved Quotations",
      value: "—",
      description: "Quotation module coming soon",
      comingSoon: true,
    },
    {
      title: "Won / Lost Leads",
      value: `${wonLeads} / ${lostLeads}`,
      description: "Lead conversion summary",
    },
  ];

  return (
    <div className="space-y-5">
      {/* Dashboard Heading */}
      <div>
        <h1 className="text-xl font-semibold text-[#252525]">
          Welcome, {user?.name || "Sales Executive"}
        </h1>

        <p className="text-sm text-[#858078] mt-1">
          Here's an overview of your sales activities.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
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
                {card.title}
              </p>

              {card.comingSoon && (
                <span className="text-[10px] rounded-full bg-[#F3F0E7] px-2 py-1 text-[#858078] whitespace-nowrap">
                  Coming Soon
                </span>
              )}
            </div>

            <h2 className="text-2xl font-semibold text-[#252525] mt-3">
              {loading ? "..." : card.value}
            </h2>

            <p className="text-xs text-[#858078] mt-1">
              {card.description}
            </p>

            {card.action && (
              <button
                type="button"
                onClick={() => onNavigate("Leads")}
                className="mt-3 text-xs font-medium text-[#A1844B] hover:text-[#80683D]"
              >
                View My Leads →
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Quick Action */}
      <div className="bg-white border border-[#E4E0D8] rounded-lg p-4">
        <h3 className="text-sm font-semibold text-[#252525]">
          Quick Actions
        </h3>

        <p className="text-xs text-[#858078] mt-1">
          Open your assigned leads to manage customer requirements and
          update lead progress.
        </p>

        <button
          type="button"
          onClick={() => onNavigate("Leads")}
          className="mt-4 rounded-md bg-[#24231F] px-4 py-2 text-xs font-medium text-white hover:bg-[#3A3934]"
        >
          Go to My Leads
        </button>
      </div>
    </div>
  );
}

export default SalesExecutiveDashboard;
