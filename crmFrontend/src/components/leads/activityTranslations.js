import { followUpType } from "../followups/followUpUi.js";

const knownActions = new Set([
  "LEAD_CREATED", "LEAD_UPDATED", "LEAD_STATUS_UPDATED", "LEAD_ASSIGNED", "LEAD_DELETED",
  "CUSTOMER_CONTACTED", "REQUIREMENT_UPDATED", "SITE_VISIT_SCHEDULED", "SITE_VISIT_COMPLETED",
  "SITE_VISIT_RESCHEDULED", "ESTIMATE_ADDED", "ESTIMATE_UPDATED", "QUOTATION_CREATED",
  "QUOTATION_UPDATED", "TEAM_LEADER_REVIEWED", "QUOTE_APPROVED", "FOLLOW_UP_CREATED",
  "FOLLOW_UP_UPDATED", "FOLLOW_UP_COMPLETED", "FOLLOW_UP_RESCHEDULED", "LEAD_WON", "LEAD_LOST", "LEAD_ON_HOLD",
]);

const descriptionKeys = {
  "Lead created successfully": ["LEAD_CREATED", "created"],
  "Lead information updated": ["LEAD_UPDATED", "updated"],
  "Lead assigned to a different team member": ["LEAD_ASSIGNED", "reassigned"],
  "Lead assigned at creation": ["LEAD_ASSIGNED", "assignedAtCreation"],
  "Lead assigned through bulk assignment": ["LEAD_ASSIGNED", "bulkAssigned"],
  "Lead status updated on assignment": ["LEAD_UPDATED", "statusOnAssignment"],
  "Follow-up details updated": ["FOLLOW_UP_UPDATED", "followUpUpdated"],
  "Follow-up date or time rescheduled": ["FOLLOW_UP_RESCHEDULED", "followUpRescheduled"],
};

export function activityTitle(activity, t) {
  let action = activity.action;
  if (action === "LEAD_UPDATED" && activity.changes?.some(({ field }) => field?.startsWith("requirements"))) action = "REQUIREMENT_UPDATED";
  else if (action === "LEAD_UPDATED" && activity.changes?.some(({ field }) => field === "leadStatus")) action = "LEAD_STATUS_UPDATED";
  return knownActions.has(action) ? t(`activity.actions.${action}`) : action || t("activity.unknownAction");
}

export function activityDescription(activity, t) {
  const description = activity.description;
  const entry = descriptionKeys[description];
  if (entry && entry[0] === activity.action) return t(`activity.descriptions.${entry[1]}`);
  if (typeof description !== "string") return description;
  const types = "(Call|WhatsApp|Email|Meeting|Site Visit)";
  let match;
  if (activity.action === "FOLLOW_UP_CREATED" && (match = description.match(new RegExp(`^${types} follow-up created\\. ([\\s\\S]*)$`)))) {
    return t("activity.descriptions.followUpCreated", { type: followUpType(t, match[1]), notes: match[2] });
  }
  if (activity.action === "FOLLOW_UP_COMPLETED" && (match = description.match(new RegExp(`^${types} follow-up marked as completed$`)))) {
    return t("activity.descriptions.followUpCompleted", { type: followUpType(t, match[1]) });
  }
  if (activity.action === "CUSTOMER_CONTACTED" && (match = description.match(new RegExp(`^Customer contacted through ${types}\\. ([\\s\\S]*)$`)))) {
    return t("activity.descriptions.customerContacted", { type: followUpType(t, match[1]), notes: match[2] });
  }
  return description;
}
