import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { chartCategories } from "../components/dashboard/chartColors";
import { getDashboardLeads as getAllLeads, getDashboardTeamLeads as getTeamLeads, getDashboardTeamMember as getTeamMember } from "../services/viewService";
import { countSalespersonWins } from "../components/dashboard/leadOverview";
import { countExecutiveLeads } from "../components/dashboard/executiveLeadSummary";
import MyLeadStatusOverview from "../components/dashboard/MyLeadStatusOverview";
import { leadValueLabel } from "../components/leads/leadDisplay";
import { getTeamPerformancePermission } from "../services/leadService";

const cards = [
  { status: "All", title: "leads.total" },
  { status: "New", title: "dashboard.newLeads" },
  { status: "Pending", title: "dashboardUi.pendingLeads" },
  { status: "Won", title: "leads.won" },
  { status: "Lost", title: "leads.lost" },
  { status: "Closed", title: "dashboardUi.closedLeads" },
];

export function isValidTeamMember(data, memberId) {
  return Boolean(data && String(data._id) === String(memberId) && Array.isArray(data.leads));
}

export default function TeamLeaderDashboard({ onOpenLeads, user }) {
  const { t, i18n } = useTranslation();
  const [leads, setLeads] = useState(null);
  const [error, setError] = useState(false);
  const [team, setTeam] = useState(null);
  const [teamError, setTeamError] = useState(false);
  const [selectedMember, setSelectedMember] = useState(null);
  const [memberDetail, setMemberDetail] = useState(null);
  const [memberError, setMemberError] = useState(false);
  const [canMonitor, setCanMonitor] = useState(false);
  useEffect(() => {
    let active = true;
    const refresh = () => getTeamPerformancePermission().then(({ data }) => { if (active) setCanMonitor(data?.monitorPerformance === true); }).catch(() => { if (active) setCanMonitor(false); });
    refresh(); window.addEventListener("focus", refresh);
    return () => { active = false; window.removeEventListener("focus", refresh); };
  }, [user?.id, user?._id]);
  useEffect(() => {
    if (!selectedMember || !canMonitor) return undefined;
    const controller = new AbortController();
    setMemberDetail(null); setMemberError(false);
    getTeamMember(selectedMember, controller.signal).then(({ data }) => {
      if (!isValidTeamMember(data, selectedMember)) throw new Error("Invalid team member data");
      if (!controller.signal.aborted) setMemberDetail(data);
    }).catch(() => { if (!controller.signal.aborted) setMemberError(true); });
    return () => controller.abort();
  }, [selectedMember, canMonitor]);
  useEffect(() => {
    let active = true;
    getAllLeads().then(({ data }) => {
      if (!Array.isArray(data)) throw new Error("Invalid leads data");
      if (active) setLeads(data.filter((lead) => String(lead.assignedSalesPerson?._id ?? lead.assignedSalesPerson ?? "") === String(user?.id ?? "")));
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [user?.id]);
  useEffect(() => {
    let active = true;
    if (!canMonitor) { setTeam(null); setSelectedMember(null); setMemberDetail(null); return () => { active = false; }; }
    setTeamError(false);
    getTeamLeads().then((result) => {
      if (!Array.isArray(result.data) || !Array.isArray(result.members)) throw new Error("Invalid team data");
      if (active) setTeam({ leads: result.data, members: result.members });
    }).catch(() => { if (active) setTeamError(true); });
    return () => { active = false; };
  }, [canMonitor]);
  const counts = leads ? countExecutiveLeads(leads) : null;
  const number = new Intl.NumberFormat(i18n.language);
  const performance = team ? countSalespersonWins(team.members.map((member) => ({ ...member, role: "Sales Executive" })), team.leads) : [];
  if (selectedMember && canMonitor) return <div className="space-y-4">
    <button type="button" onClick={() => setSelectedMember(null)} className="text-sm font-medium text-[#80683D] hover:underline">{t("dashboardUi.backTeam")}</button>
    {memberError ? <p role="alert" className="text-sm text-red-700">{t("dashboardUi.memberError")}</p> : !isValidTeamMember(memberDetail, selectedMember) ? <p role="status" className="text-sm text-[#858078]">{t("dashboardUi.memberLoading")}</p> : <TeamMemberDetail member={memberDetail} number={number} />}
  </div>;
  return <div className="space-y-5">
    <h1 className="text-xl font-semibold text-[#252525]">{t("dashboardUi.dashboardOverview")}</h1>
    <section className="space-y-3" aria-labelledby="my-leads-title">
      <h2 id="my-leads-title" className="text-lg font-semibold text-[#252525]">{t("navigation.myLeads")}</h2>
      {error && <p role="alert" className="text-sm text-red-700">{t("dashboardUi.myLeadsError")}</p>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {cards.map((card) => <button key={card.status} type="button" onClick={() => onOpenLeads(card.status)} className="rounded-lg border border-[#E4E0D8] bg-white px-4 py-3 text-left transition-colors hover:border-[#B99550] focus-visible:outline-2 focus-visible:outline-[#B99550]">
          <span className="block text-xs text-[#858078]">{t(card.title)}</span>
          <span className="mt-1 block text-xl font-semibold text-[#252525]">{counts ? number.format(counts[card.status]) : error ? "—" : "..."}</span>
        </button>)}
      </div>
    </section>
    <MyLeadStatusOverview leads={leads || []} loading={!leads} error={error} />
    <TeamPerformanceSections canMonitor={canMonitor} team={team} teamError={teamError} performance={performance} number={number} onOpen={setSelectedMember} />
  </div>;
}

export function TeamPerformanceSections({ canMonitor, team, teamError, performance, number, onOpen }) {
  const { t } = useTranslation();
  if (!canMonitor) return null;
  return <><section className="overflow-hidden rounded-lg border border-[#E4E0D8] bg-white" aria-labelledby="my-sales-team-title">
      <h2 id="my-sales-team-title" className="px-5 py-4 text-lg font-semibold text-[#252525]">{t("dashboardUi.myTeam")}</h2>
      {teamError ? <p role="alert" className="px-5 pb-4 text-sm text-red-700">{t("dashboardUi.teamError")}</p> : !team ? <p role="status" className="px-5 pb-4 text-sm text-[#858078]">{t("dashboardUi.teamLoading")}</p> : !team.members.length ? <p className="px-5 pb-4 text-sm text-[#858078]">{t("dashboardUi.teamEmpty")}</p> : <TeamMemberTable members={team.members} leads={team.leads} onOpen={onOpen} />}
    </section>
    <section className="rounded-lg border border-[#E4E0D8] bg-white p-5" aria-labelledby="team-performance-title">
      <h2 id="team-performance-title" className="text-lg font-semibold text-[#252525]">{t("dashboardUi.teamPerformance")}</h2>
      {teamError ? <p role="alert" className="mt-2 text-sm text-red-700">{t("dashboardUi.teamPerformanceError")}</p> : !team ? <p role="status" className="mt-2 text-sm text-[#858078]">{t("dashboardUi.teamPerformanceLoading")}</p> : !performance.length ? <p className="mt-2 text-sm text-[#858078]">{t("dashboardUi.teamEmpty")}</p> :
        <ul className="mt-4 max-w-3xl space-y-4" aria-label={t("dashboardUi.teamPerformance")}>
          {performance.map((member, index) => <li key={member.id}><TeamPerformanceCard member={member} number={number} color={chartCategories[index % chartCategories.length].color} /></li>)}
        </ul>}
    </section></>;
}

export function teamLeadSummary(leads) {
  const counts = { Total: leads.length, Pending: 0, Won: 0, Lost: 0, Closed: 0 };
  for (const lead of leads) {
    if (["Won", "Lost", "Closed"].includes(lead.leadStatus)) counts[lead.leadStatus]++;
    else counts.Pending++;
  }
  return counts;
}

export function TeamMemberTable({ members, leads, onOpen }) {
  const { t } = useTranslation();
  return <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm">
    <thead className="bg-[#F3F0E7] text-[#555149]"><tr><th scope="col" className="px-5 py-3">{t("roles.Sales Executive")}</th><th scope="col" className="px-5 py-3">{t("dashboardUi.assignedLeads")}</th><th scope="col" className="px-5 py-3">{t("dashboardUi.chartLabels.Won")}</th><th scope="col" className="px-5 py-3"><span className="sr-only">{t("dashboardUi.details")}</span></th></tr></thead>
    <tbody className="divide-y divide-[#E4E0D8]">{members.map((member) => {
      const summary = teamLeadSummary(leads.filter((lead) => String(lead.assignedSalesPerson?._id || lead.assignedSalesPerson || "") === String(member._id)));
      return <tr key={member._id} tabIndex={0} role="link" aria-label={t("dashboardUi.viewPerson", { name: member.name })} onClick={() => onOpen(member._id)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onOpen(member._id); } }} className="cursor-pointer hover:bg-[#FAF9F6] focus-visible:outline-2 focus-visible:outline-[#B99550]">
        <td className="px-5 py-3 font-medium text-[#252525]">{member.name}</td><td className="px-5 py-3">{summary.Total}</td><td className="px-5 py-3">{summary.Won}</td><td className="px-5 py-3 text-right text-[#80683D]">{t("dashboardUi.viewDetails")}</td>
      </tr>;
    })}</tbody>
  </table></div>;
}

export function TeamMemberDetail({ member, number, onOpenLead }) {
  const { t } = useTranslation();
  const leads = Array.isArray(member.leads) ? member.leads : [];
  const summary = teamLeadSummary(leads);
  return <div className="space-y-5">
    <section className="rounded-lg border border-[#E4E0D8] bg-white p-5"><h1 className="text-xl font-semibold text-[#252525]">{member.name}</h1><p className="mt-1 text-sm text-[#858078]">{t("roles.Sales Executive")} · {t(member.isActive ? "dashboardUi.active" : "dashboardUi.inactive")}</p>
      <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-3">{[["email", member.email], ["mobile", member.mobile], ["department", member.department]].map(([label, value]) => <div key={label}><dt className="text-[#858078]">{t(`dashboardUi.fields.${label}`)}</dt><dd className="mt-1 break-words text-[#252525]">{value || "—"}</dd></div>)}</dl>
    </section>
    <section aria-label={t("dashboardUi.performanceSummary")} className="grid grid-cols-2 gap-3 sm:grid-cols-5">{Object.entries(summary).map(([label, value]) => <div key={label} className="rounded-lg border border-[#E4E0D8] bg-white p-4"><p className="text-xs text-[#858078]">{t(`dashboardUi.chartLabels.${label}`)}</p><p className="mt-1 text-xl font-semibold text-[#252525]">{number.format(value)}</p></div>)}</section>
    <section className="overflow-hidden rounded-lg border border-[#E4E0D8] bg-white"><h2 className="px-5 py-4 text-lg font-semibold text-[#252525]">{t("dashboardUi.assignedLeads")}</h2>{leads.length ? <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="bg-[#F3F0E7] text-[#555149]"><tr>{["lead", "customer", "mobile", "email", "city", "status"].map((label) => <th scope="col" key={label} className="px-4 py-3">{t(`dashboardUi.fields.${label}`)}</th>)}</tr></thead><tbody className="divide-y divide-[#E4E0D8]">{leads.map((lead) => <tr key={lead._id} tabIndex={onOpenLead ? 0 : undefined} aria-label={onOpenLead ? t("dashboardUi.openLead", { name: lead.customerName || t("dashboardUi.fields.lead").toLowerCase() }) : undefined} onClick={onOpenLead ? () => onOpenLead(lead._id) : undefined} onKeyDown={onOpenLead ? (event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); onOpenLead(lead._id); } } : undefined} className={onOpenLead ? "cursor-pointer hover:bg-[#FAF9F6] focus-visible:outline-2 focus-visible:outline-[#B99550]" : undefined}>{[lead.leadNumber, lead.customerName, lead.mobileNumber, lead.emailAddress, lead.city, lead.leadStatus].map((value, index) => <td key={index} className="px-4 py-3">{index === 5 && value ? (value === "Assigned" ? t("leads.statuses.new") : leadValueLabel(t, "leadStatus", value)) : value || "—"}</td>)}</tr>)}</tbody></table></div> : <p className="px-5 pb-5 text-sm text-[#858078]">{t("dashboardUi.noAssignedLeads")}</p>}</section>
  </div>;
}

export function TeamPerformanceCard({ member, number, color }) {
  const { t } = useTranslation();
  return <article aria-label={t("dashboardUi.personPercentage", { name: member.name, percentage: member.performance.toFixed(1) })}>
    <div className="flex items-center justify-between gap-4 text-sm">
      <h3 className="min-w-0 break-words font-medium text-[#555149]">{member.name}</h3>
      <span className="shrink-0 font-semibold tabular-nums text-[#252525]">{member.performance.toFixed(1)}%</span>
    </div>
    <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#EDEAE4]" role="progressbar" aria-label={t("dashboardUi.personPerformance", { name: member.name })} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Number(member.performance.toFixed(1))} aria-valuetext={t("dashboardUi.wonAssigned", { won: number.format(member.won), total: number.format(member.total), percentage: member.performance.toFixed(1) })}>
      <div className="h-full rounded-full" style={{ width: `${member.performance}%`, backgroundColor: color }} />
    </div>
    <p className="mt-1 text-xs text-[#858078]">{t("dashboardUi.wonAssignedLabel")}: {number.format(member.won)} / {number.format(member.total)}</p>
  </article>;
}
