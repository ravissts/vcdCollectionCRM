export function duplicateLeadMessage(leads, data) {
  const mobile = String(data.mobileNumber || "").trim();
  const email = String(data.emailAddress || "").trim().toLowerCase();
  if (mobile && leads.some((lead) => String(lead.mobileNumber || "").trim() === mobile)) {
    return "Mobile number already exists";
  }
  if (email && leads.some((lead) => String(lead.emailAddress || "").trim().toLowerCase() === email)) {
    return "Email address already exists";
  }
  return "";
}
