export function mayChangeAssignment(permissions, assignedSalesPerson) {
  return assignedSalesPerson ? permissions.reassign : permissions.assign;
}

export function drawerAssignmentAccess({ actorRole, actorId, assignedId, leadId, assignmentAccess, hasUpdate, teamData, verifiedScope }) {
  const ownLead = Boolean(actorId && assignedId && String(actorId) === String(assignedId));
  const permitted = Boolean(hasUpdate && (assignedId ? assignmentAccess?.reassign : assignmentAccess?.assign));
  const checkTeamScope = Boolean(permitted && actorRole === "Team Leader" && assignedId && !ownLead && !teamData);
  const verified = checkTeamScope && verifiedScope?.leadId === String(leadId) && verifiedScope?.assignedId === String(assignedId);
  return { checkTeamScope, canAssign: Boolean(permitted && (actorRole === "Admin" || ownLead || (actorRole === "Team Leader" && (teamData || verified)))) };
}
