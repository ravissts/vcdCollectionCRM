import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { chartCategories } from "../components/dashboard/chartColors";
import { getAllLeads, getTeamLeads } from "../services/leadService";
import { countSalespersonWins } from "../components/dashboard/leadOverview";
import { countExecutiveLeads } from "../components/dashboard/executiveLeadSummary";

const cards = [
  { status: "All", title: "Total Leads" },
  { status: "New", title: "New Leads" },
  { status: "Pending", title: "Pending Leads" },
  { status: "Won", title: "Won Leads" },
  { status: "Lost", title: "Lost Leads" },
  { status: "Closed", title: "Closed Leads" },
];

export default function TeamLeaderDashboard({ onOpenLeads }) {
  const { i18n } = useTranslation();
  const [leads, setLeads] = useState(null);
  const [error, setError] = useState(false);
  const [team, setTeam] = useState(null);
  const [teamError, setTeamError] = useState(false);
  useEffect(() => {
    let active = true;
    getAllLeads().then(({ data }) => {
      if (!Array.isArray(data)) throw new Error("Invalid leads data");
      if (active) setLeads(data);
    }).catch(() => { if (active) setError(true); });
    getTeamLeads().then((result) => {
      if (!Array.isArray(result.data) || !Array.isArray(result.members)) throw new Error("Invalid team data");
      if (active) setTeam({ leads: result.data, members: result.members });
    }).catch(() => { if (active) setTeamError(true); });
    return () => { active = false; };
  }, []);
  const counts = leads ? countExecutiveLeads(leads) : null;
  const number = new Intl.NumberFormat(i18n.language);
  const performance = team ? countSalespersonWins(team.members.map((member) => ({ ...member, role: "Sales Executive" })), team.leads) : [];
  return <div className="space-y-5">
    <h1 className="text-xl font-semibold text-[#252525]">Dashboard Overview</h1>
    <section className="space-y-3" aria-labelledby="my-leads-title">
      <h2 id="my-leads-title" className="text-lg font-semibold text-[#252525]">My Leads</h2>
      {error && <p role="alert" className="text-sm text-red-700">Unable to load your leads.</p>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {cards.map((card) => <button key={card.status} type="button" onClick={() => onOpenLeads(card.status)} className="rounded-lg border border-[#E4E0D8] bg-white px-4 py-3 text-left transition-colors hover:border-[#B99550] focus-visible:outline-2 focus-visible:outline-[#B99550]">
          <span className="block text-xs text-[#858078]">{card.title}</span>
          <span className="mt-1 block text-xl font-semibold text-[#252525]">{counts ? number.format(counts[card.status]) : error ? "—" : "..."}</span>
        </button>)}
      </div>
    </section>
    <section className="rounded-lg border border-[#E4E0D8] bg-white p-5" aria-labelledby="team-performance-title">
      <h2 id="team-performance-title" className="text-lg font-semibold text-[#252525]">Team Performance</h2>
      {teamError ? <p role="alert" className="mt-2 text-sm text-red-700">Unable to load team performance.</p> : !team ? <p role="status" className="mt-2 text-sm text-[#858078]">Loading team performance...</p> : !performance.length ? <p className="mt-2 text-sm text-[#858078]">No Sales Executives assigned to your team.</p> :
        <ul className="mt-4 max-w-3xl space-y-4" aria-label="Team performance">
          {performance.map((member, index) => <li key={member.id}><TeamPerformanceCard member={member} number={number} color={chartCategories[index % chartCategories.length].color} /></li>)}
        </ul>}
    </section>
  </div>;
}

export function TeamPerformanceCard({ member, number, color }) {
  return <article aria-label={`${member.name}: ${member.performance.toFixed(1)}% performance`}>
    <div className="flex items-center justify-between gap-4 text-sm">
      <h3 className="min-w-0 break-words font-medium text-[#555149]">{member.name}</h3>
      <span className="shrink-0 font-semibold tabular-nums text-[#252525]">{member.performance.toFixed(1)}%</span>
    </div>
    <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#EDEAE4]" role="progressbar" aria-label={`${member.name} performance`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Number(member.performance.toFixed(1))} aria-valuetext={`${number.format(member.won)} won out of ${number.format(member.total)} assigned leads, ${member.performance.toFixed(1)}%`}>
      <div className="h-full rounded-full" style={{ width: `${member.performance}%`, backgroundColor: color }} />
    </div>
    <p className="mt-1 text-xs text-[#858078]">Won Leads / Total Assigned Leads: {number.format(member.won)} / {number.format(member.total)}</p>
  </article>;
}
