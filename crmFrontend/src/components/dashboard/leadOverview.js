export function countLeadOverview(leads) {
  const counts = { All: leads.length, New: 0, Pending: 0, Won: 0, Lost: 0 };
  for (const lead of leads) {
    if (["New", "Pending", "Won", "Lost"].includes(lead.leadStatus)) counts[lead.leadStatus]++;
  }
  return counts;
}

export function countLeadStatusChart(leads, quotationTotal) {
  const counts = { New: 0, Assigned: 0, Contacted: 0, Won: 0, Lost: 0 };
  for (const lead of leads) {
    if (Object.hasOwn(counts, lead.leadStatus)) counts[lead.leadStatus]++;
  }
  return { ...counts, "Total Quotations": quotationTotal };
}

export function countLeadSources(leads) {
  const counts = new Map();
  for (const lead of leads) {
    const source = typeof lead.leadSource === "string" ? lead.leadSource.trim() || "Other" : "Other";
    counts.set(source, (counts.get(source) || 0) + 1);
  }
  return [...counts].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
}

export function countSalespersonWins(users, leads) {
  const rows = new Map(users.filter((user) => ["Sales Executive", "Team Leader"].includes(user.role)).map((user) => {
    const id = String(user._id ?? user.id);
    return [id, { id, name: user.name || "Unnamed", won: 0, total: 0 }];
  }));
  for (const lead of leads) {
    const assignee = lead.assignedSalesPerson;
    const id = assignee && typeof assignee === "object" ? assignee._id ?? assignee.id : assignee;
    const row = rows.get(String(id ?? ""));
    if (row) {
      row.total++;
      if (lead.leadStatus === "Won") row.won++;
    }
  }
  return [...rows.values()].map((row) => ({ ...row, performance: row.total ? row.won / row.total * 100 : 0 })).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}
