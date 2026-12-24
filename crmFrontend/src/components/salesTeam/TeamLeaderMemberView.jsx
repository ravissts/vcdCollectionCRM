import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getTeamMember, getTeamMemberLead, updateLeadFromDrawer, getAssignmentPermissions, getLeadManagementPermissions, getTeamPerformancePermission } from "../../services/leadService";
import { isValidTeamMember, TeamMemberDetail } from "../../pages/TeamLeaderDashboard";
import LeadView from "../leads/LeadView";
import SalesTeamView from "./SalesTeamView";

export default function TeamLeaderMemberView({ user, viewer, onClose, onEdit }) {
  const { t, i18n } = useTranslation();
  const [assignmentAccess, setAssignmentAccess] = useState({ assign: false, reassign: false, bulkAssign: false });
  const [managementAccess, setManagementAccess] = useState({});
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState(false);
  const [selectedLead, setSelectedLead] = useState(null);
  const [leadData, setLeadData] = useState(null);
  const [leadError, setLeadError] = useState(false);
  const [canMonitor, setCanMonitor] = useState(null);
  useEffect(() => {
    let active = true;
    const refresh = () => getTeamPerformancePermission().then(({ data }) => { if (active) setCanMonitor(data?.monitorPerformance === true); }).catch(() => { if (active) setCanMonitor(false); });
    refresh(); window.addEventListener("focus", refresh);
    return () => { active = false; window.removeEventListener("focus", refresh); };
  }, [viewer?.id, viewer?._id]);

  useEffect(() => {
    let active = true;
    getAssignmentPermissions().then(({ data }) => { if (active) setAssignmentAccess({ assign: data?.assign === true, reassign: data?.reassign === true, bulkAssign: data?.bulkAssign === true }); }).catch(() => { if (active) setAssignmentAccess({ assign: false, reassign: false, bulkAssign: false }); });
    return () => { active = false; };
  }, [viewer?.id, viewer?._id, viewer?.role, selectedLead]);

  useEffect(() => {
    let active = true;
    const refresh = () => getLeadManagementPermissions().then(({ data }) => { if (active) setManagementAccess(data || {}); }).catch(() => { if (active) setManagementAccess({}); });
    refresh(); window.addEventListener("focus", refresh);
    return () => { active = false; window.removeEventListener("focus", refresh); };
  }, [viewer?.id]);

  useEffect(() => {
    if (!selectedLead || !canMonitor) return undefined;
    const controller = new AbortController();
    setLeadData(null); setLeadError(false);
    getTeamMemberLead(user._id, selectedLead, controller.signal).then(({ data }) => {
      if (!data || String(data.lead?._id) !== String(selectedLead) || ![data.activities, data.followUps, data.quotations].every(Array.isArray)) throw new Error("Invalid lead data");
      if (!controller.signal.aborted) setLeadData(data);
    }).catch(() => { if (!controller.signal.aborted) setLeadError(true); });
    return () => controller.abort();
  }, [user._id, selectedLead, managementAccess.viewActivity, canMonitor]);

  useEffect(() => {
    if (!canMonitor) return undefined;
    const controller = new AbortController();
    setDetail(null); setError(false);
    getTeamMember(user._id, controller.signal).then(({ data }) => {
      if (!isValidTeamMember(data, user._id)) throw new Error("Invalid team member data");
      if (!controller.signal.aborted) setDetail(data);
    }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [user._id, canMonitor]);

  if (canMonitor === false) return <SalesTeamView user={user} onClose={onClose} onEdit={onEdit} />;

  return <div className="space-y-4">
    <div className="flex justify-between gap-3">
      <button type="button" onClick={onClose} className="text-sm font-medium text-[#80683D] hover:underline">{t("teamUi.backTeam")}</button>
      {onEdit && isValidTeamMember(detail, user._id) && <button type="button" onClick={() => onEdit(detail)} className="rounded-lg bg-[#24231F] px-4 py-2 text-sm text-white">{t("teamUi.Edit Member")}</button>}
    </div>
    {error ? <p role="alert" className="text-sm text-red-700">{t("dashboardUi.memberError")}</p> :
      !isValidTeamMember(detail, user._id) ? <p role="status" className="text-sm text-[#858078]">{t("dashboardUi.memberLoading")}</p> :
        <TeamMemberDetail member={detail} number={new Intl.NumberFormat(i18n.language)} onOpenLead={setSelectedLead} />}
    {selectedLead && !leadData && <div className="rounded-lg border border-[#E4E0D8] bg-white p-4"><button type="button" onClick={() => setSelectedLead(null)} className="text-sm text-[#80683D] hover:underline">{t("leadDrawer.backAssigned")}</button>{leadError ? <p role="alert" className="mt-2 text-sm text-red-700">{t("teamUi.leadError")}</p> : <p role="status" className="mt-2 text-sm">{t("teamUi.leadLoading")}</p>}</div>}
    {selectedLead && String(leadData?.lead?._id) === String(selectedLead) && <LeadView key={selectedLead} lead={leadData.lead} teamData={leadData} user={viewer} assignmentAccess={assignmentAccess} managementAccess={managementAccess} onUpdate={async (id, changes) => { const result = await updateLeadFromDrawer(id, changes); setSelectedLead(null); setLeadData(null); setDetail(null); const refreshed = await getTeamMember(user._id); setDetail(refreshed.data); return result.data; }} onClose={() => { setSelectedLead(null); setLeadData(null); }} />}
  </div>;
}
