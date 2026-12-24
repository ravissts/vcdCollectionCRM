
const express = require("express");
const router = express.Router();

const {
  createLead,
  getAllLeads,
  getTeamLeads,
  getTeamMember,
  getTeamMemberLead,
  getSingleLead,
  updateLead,
  updateLeadFromDrawer,
  getDrawerAssignees,
  getAssignmentPermissions,
  bulkAssignLeads,
  deleteLead,
  getLeadActivities,
  getLeadWorkspaceHistory,
} = require("../controllers/leadController");

const authMiddleware = require("../middleware/authMiddleware");
const User = require("../models/User");
const Lead = require("../models/Lead");
const { loadLeadVisibility, leadVisibilityFilter } = require("../services/leadVisibility");
const { loadLeadManagement } = require("../services/leadManagementPermissions");
const mongoose = require("mongoose");
const { ensureLegacyWorkspaces } = require("../services/legacyLeadWorkspace");
const { loadFollowUpPermissions } = require("../middleware/followUpPermissions");
const { loadAssignmentAccess } = require("../services/leadAssignmentPermissions");

router.use(authMiddleware, async (req, res, next) => {
  if (!mongoose.isObjectIdOrHexString(req.user?.id)) {
    return res.status(401).json({ success: false, message: "Invalid account" });
  }

  const user = await User.findOne({ _id: req.user.id, isActive: true })
    .select("role")
    .lean();

  if (!user) {
    return res.status(403).json({ success: false, message: "Account is inactive or unavailable" });
  }

  req.user = { id: user._id, role: user.role };
  next();
});
router.use(ensureLegacyWorkspaces);

async function loadVisibility(req, res, next) {
  try {
    const visibility = await loadLeadVisibility(req.user.id);
    if (!visibility) return res.status(403).json({ success: false, message: "Account is inactive or unavailable" });
    req.leadVisibility = visibility;
    req.user = { ...req.user, id: visibility.actor._id, role: visibility.actor.role };
    next();
  } catch { return res.status(500).json({ success: false, message: "Unable to verify lead visibility" }); }
}

async function loadManagement(req, res, next) {
  try {
    const access = await loadLeadManagement(req.user.id);
    if (!access) return res.status(403).json({ success: false, message: "Account is inactive or unavailable" });
    req.managementAccess = access.permissions;
    req.user = { ...req.user, id: access.actor.id, role: access.actor.role };
    next();
  } catch { return res.status(500).json({ success: false, message: "Unable to verify lead permissions" }); }
}

function requireManagementPermission(name) {
  return (req, res, next) => req.managementAccess?.[name] ? next() : res.status(403).json({ success: false, message: `Lead ${name} permission required` });
}

function requireTeamVisibility(req, res, next) {
  if (!req.leadVisibility.all && !req.leadVisibility.team) return res.status(403).json({ success: false, message: "Team lead visibility required" });
  next();
}

async function loadTeamPerformance(req, res, next) {
  try {
    const actor = await loadAssignmentAccess(req.user.id);
    if (!actor) return res.status(403).json({ success: false, message: "Account is inactive or unavailable" });
    req.user = { ...req.user, id: actor.id, role: actor.role };
    req.canMonitorPerformance = actor.admin || actor.permissions?.["salesTeam:monitorPerformance"] === true;
    next();
  } catch { return res.status(500).json({ success: false, message: "Unable to verify team performance permission" }); }
}

function requireTeamPerformance(req, res, next) {
  return req.canMonitorPerformance ? next() : res.status(403).json({ success: false, message: "Team performance permission required" });
}

async function requireVisibleLead(req, res, next) {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return next();
  try {
    if (!await Lead.exists({ _id: req.params.id, ...leadVisibilityFilter(req.leadVisibility) })) return res.status(404).json({ success: false, message: "Lead not found or access denied" });
    next();
  } catch { return res.status(500).json({ success: false, message: "Unable to verify lead visibility" }); }
}

// Protected Lead APIs
router.post("/", createLead);
router.get("/", loadVisibility, getAllLeads);
router.get("/assignment-permissions", getAssignmentPermissions);
router.get("/create-permission", async (req, res) => {
  try {
    const actor = await loadAssignmentAccess(req.user.id);
    if (!actor) return res.status(403).json({ success: false, message: "Account is inactive or unavailable" });
    return res.json({ success: true, data: { role: actor.role, create: actor.admin || actor.permissions?.["leads:create"] === true } });
  } catch { return res.status(500).json({ success: false, message: "Unable to verify lead creation permission" }); }
});
router.get("/management-permissions", loadManagement, (req, res) => res.json({ success: true, data: { ...req.managementAccess, role: req.user.role } }));
router.get("/visibility-permissions", loadVisibility, (req, res) => res.json({ success: true, data: { all: req.leadVisibility.all, team: req.leadVisibility.team, assigned: req.leadVisibility.assigned } }));
router.get("/team-performance-permission", loadTeamPerformance, (req, res) => res.json({ success: true, data: { role: req.user.role, monitorPerformance: req.canMonitorPerformance } }));
router.get("/team", loadTeamPerformance, requireTeamPerformance, loadVisibility, requireTeamVisibility, getTeamLeads);
router.get("/team/:id", loadTeamPerformance, requireTeamPerformance, loadVisibility, requireTeamVisibility, getTeamMember);
router.get("/team/:id/leads/:leadId", loadVisibility, requireTeamVisibility, loadManagement, loadFollowUpPermissions, getTeamMemberLead);
router.put("/bulk-assignment", loadVisibility, bulkAssignLeads);

// Lead Activity API
router.get("/:id/activities", loadVisibility, loadManagement, requireManagementPermission("viewActivity"), getLeadActivities);
router.get("/:id/workspace-history", getLeadWorkspaceHistory);
router.put("/:id/drawer", loadVisibility, requireVisibleLead, loadManagement, updateLeadFromDrawer);
router.get("/:id/drawer/assignees", loadVisibility, requireVisibleLead, getDrawerAssignees);

// GET Single Lead
router.get("/:id", loadVisibility, getSingleLead);

// PUT /api/leads/:id
router.put("/:id", loadVisibility, requireVisibleLead, loadManagement, updateLead);

// DELETE /api/leads/:id
router.delete("/:id", loadVisibility, requireVisibleLead, loadManagement, requireManagementPermission("delete"), deleteLead);

module.exports = router;
