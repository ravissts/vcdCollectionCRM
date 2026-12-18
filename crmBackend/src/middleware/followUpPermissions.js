const { loadAssignmentAccess } = require("../services/leadAssignmentPermissions");

async function loadFollowUpPermissions(req, res, next) {
  try {
    const actor = await loadAssignmentAccess(req.user?.id);
    if (!actor) return res.status(403).json({ success: false, message: "Account is inactive or unavailable" });
    req.user = { ...req.user, id: actor.id, role: actor.role };
    req.followUpPermissions = { role: actor.role };
    for (const name of ["view", "create", "update", "delete"]) req.followUpPermissions[name] = actor.admin || actor.permissions?.[`followUps:${name}`] === true;
    req.followUpPermissions.scheduleSiteVisit = actor.admin || actor.permissions?.["siteVisits:schedule"] === true;
    next();
  } catch {
    return res.status(500).json({ success: false, message: "Unable to verify follow-up permissions" });
  }
}

function requireFollowUpPermission(name) {
  return (req, res, next) => req.followUpPermissions?.[name] ? next() : res.status(403).json({ success: false, message: `Follow-up ${name} permission required` });
}
module.exports = { loadFollowUpPermissions, requireFollowUpPermission };
