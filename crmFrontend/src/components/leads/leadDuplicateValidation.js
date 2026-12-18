export function duplicateLeadFields(leads, data) {
  const mobile = String(data.mobileNumber || "").trim();
  const email = String(data.emailAddress || "").trim().toLowerCase();
  return {
    mobileNumber: Boolean(mobile && leads.some((lead) => String(lead.mobileNumber || "").trim() === mobile)),
    emailAddress: Boolean(email && leads.some((lead) => String(lead.emailAddress || "").trim().toLowerCase() === email)),
  };
}

export function duplicateLeadMessage(leads, data) {
  const duplicates = duplicateLeadFields(leads, data);
  return duplicates.mobileNumber ? "Mobile number already exists" : duplicates.emailAddress ? "Email address already exists" : "";
}
