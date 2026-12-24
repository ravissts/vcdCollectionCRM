export const pendingStatuses = new Set(["Pending", "New", "Assigned", "Contacted", "Interested", "Confirmed", "In Progress", "Requirement Collected", "Site Visit Scheduled", "Site Visit Completed", "Estimation in Progress", "Quotation Prepared", "Under Verification", "Approved", "Negotiation", "Follow-up", "On Hold"]);

export function buildSalespersonReport(users, leads) {
  const rows = new Map(users.filter((user) => user.role !== "Admin").map((user) => [String(user._id || user.id), { id: String(user._id || user.id), name: user.name, assigned: 0, won: 0, lost: 0, pending: 0 }]));
  const seen = new Set();
  let unclassified = 0;
  for (const lead of leads) {
    const id = lead._id == null ? null : String(lead._id);
    if (id && seen.has(id)) continue;
    if (id) seen.add(id);
    const assignee = lead.assignedSalesPerson;
    const row = rows.get(String(assignee?._id || assignee || ""));
    if (!row) continue;
    row.assigned++;
    if (lead.leadStatus === "Won") row.won++;
    else if (lead.leadStatus === "Lost") row.lost++;
    else if (pendingStatuses.has(lead.leadStatus)) row.pending++;
    else unclassified++;
  }
  return { rows: [...rows.values()].sort((a, b) => (a.name || "").localeCompare(b.name || "") || a.id.localeCompare(b.id)), unclassified };
}
