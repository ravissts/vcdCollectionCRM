const { loadLeadVisibility } = require("../services/leadVisibility");

async function requireOwnLeadVisibility(req, res, next) {
  try {
    const visibility = await loadLeadVisibility(req.user.id);
    if (!visibility) return res.status(403).json({ success: false, message: "Account is inactive or unavailable" });
    req.user = { ...req.user, id: visibility.actor._id, role: visibility.actor.role };
    if (!visibility.all && !visibility.assigneeIds.some((id) => String(id) === String(visibility.actor._id))) {
      return res.status(403).json({ success: false, message: "Lead visibility required" });
    }
    next();
  } catch { return res.status(500).json({ success: false, message: "Unable to verify lead visibility" }); }
}
module.exports = { requireOwnLeadVisibility };
