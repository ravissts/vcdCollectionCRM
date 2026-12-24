import { isTeamMemberNewStatus } from "../leads/leadStatusRules.js";

export function countExecutiveLeads(leads) {
  const counts = { All: leads.length, New: 0, Pending: 0, Won: 0, Lost: 0, Closed: 0 };
  for (const lead of leads) {
    if (isTeamMemberNewStatus(lead.leadStatus)) { counts.New++; continue; }
    if (["New", "Pending", "Won", "Lost", "Closed"].includes(lead.leadStatus)) counts[lead.leadStatus]++;
  }
  return counts;
}

export function executiveLeadPerformance(counts) {
  return counts.All ? counts.Won / counts.All * 100 : 0;
}
