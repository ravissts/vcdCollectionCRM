export const standardStatuses = ["Pending", "Won", "Lost", "Closed"];
const legacyWorkingStatuses = new Set(["New", "Assigned", "Contacted", "Interested", "Confirmed", "In Progress", "Requirement Collected", "Site Visit Scheduled", "Site Visit Completed", "Estimation in Progress", "Quotation Prepared", "Under Verification", "Approved", "Negotiation", "Follow-up", "On Hold"]);
export const displayStatus = (status) => status === "Converted" ? "Won" : legacyWorkingStatuses.has(status) ? "Pending" : standardStatuses.includes(status) ? status : "";
export const editableDisplayStatus = (status) => ["Assigned", "Follow-up"].includes(status) ? status : displayStatus(status);
export const isSalesStatusLocked = (status) => !displayStatus(status) || ["Won", "Lost", "Closed"].includes(displayStatus(status));
export const isTeamMemberNewStatus = (status) => status === "New" || status === "Assigned";
