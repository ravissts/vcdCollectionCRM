import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getTeamMember, getTeamMemberLead } from "../../services/leadService";
import { isValidTeamMember, TeamMemberDetail } from "../../pages/TeamLeaderDashboard";
import LeadView from "../leads/LeadView";

export default function TeamLeaderMemberView({ user, viewer, onClose, onEdit }) {
  const { i18n } = useTranslation();
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState(false);
  const [selectedLead, setSelectedLead] = useState(null);
  const [leadData, setLeadData] = useState(null);
  const [leadError, setLeadError] = useState(false);

  useEffect(() => {
    if (!selectedLead) return undefined;
    const controller = new AbortController();
    setLeadData(null); setLeadError(false);
    getTeamMemberLead(user._id, selectedLead, controller.signal).then(({ data }) => {
      if (!data || String(data.lead?._id) !== String(selectedLead) || ![data.activities, data.followUps, data.quotations].every(Array.isArray)) throw new Error("Invalid lead data");
      if (!controller.signal.aborted) setLeadData(data);
    }).catch(() => { if (!controller.signal.aborted) setLeadError(true); });
    return () => controller.abort();
  }, [user._id, selectedLead]);

  useEffect(() => {
    const controller = new AbortController();
    setDetail(null); setError(false);
    getTeamMember(user._id, controller.signal).then(({ data }) => {
      if (!isValidTeamMember(data, user._id)) throw new Error("Invalid team member data");
      if (!controller.signal.aborted) setDetail(data);
    }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [user._id]);

  return <div className="space-y-4">
    <div className="flex justify-between gap-3">
      <button type="button" onClick={onClose} className="text-sm font-medium text-[#80683D] hover:underline">← Back to Sales Team</button>
      {isValidTeamMember(detail, user._id) && <button type="button" onClick={() => onEdit?.(detail)} className="rounded-lg bg-[#24231F] px-4 py-2 text-sm text-white">Edit Member</button>}
    </div>
    {error ? <p role="alert" className="text-sm text-red-700">Unable to load this team member. They may no longer be on your team.</p> :
      !isValidTeamMember(detail, user._id) ? <p role="status" className="text-sm text-[#858078]">Loading team member...</p> :
        <TeamMemberDetail member={detail} number={new Intl.NumberFormat(i18n.language)} onOpenLead={setSelectedLead} />}
    {selectedLead && !leadData && <div className="rounded-lg border border-[#E4E0D8] bg-white p-4"><button type="button" onClick={() => setSelectedLead(null)} className="text-sm text-[#80683D] hover:underline">← Back to assigned leads</button>{leadError ? <p role="alert" className="mt-2 text-sm text-red-700">Unable to load this lead. It may no longer be assigned to this team member.</p> : <p role="status" className="mt-2 text-sm">Loading lead details...</p>}</div>}
    {selectedLead && String(leadData?.lead?._id) === String(selectedLead) && <LeadView key={selectedLead} lead={leadData.lead} teamData={leadData} user={viewer} onClose={() => { setSelectedLead(null); setLeadData(null); }} />}
  </div>;
}
