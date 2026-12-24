const { loadAssignmentAccess } = require("../services/leadAssignmentPermissions");

async function loadViewPermissions(req, res, next) {
  try {
    const actor = await loadAssignmentAccess(req.user?.id);
    if (!actor) return res.status(403).json({ success: false, message: "Account is inactive or unavailable" });
    req.user = { ...req.user, id: actor.id, role: actor.role };
    req.viewPermissions = {
      role: actor.role,
      dashboard: actor.admin || actor.permissions?.["dashboard:view"] === true,
      reports: actor.admin || actor.permissions?.["reports:view"] === true,
    };
    next();
  } catch {
    return res.status(500).json({ success: false, message: "Unable to verify view permissions" });
  }
}

function requireViewPermission(name) {
  return (req, res, next) => req.viewPermissions?.[name] ? next() : res.status(403).json({ success: false, message: `${name} view permission required` });
}

module.exports = { loadViewPermissions, requireViewPermission };
