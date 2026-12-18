
const express = require("express");
const router = express.Router();

const {
  createFollowUp,
  getAllFollowUps,
  getSingleFollowUp,
  updateFollowUp,
} = require("../controllers/followUpController");

const authMiddleware = require("../middleware/authMiddleware");
const { ensureLegacyWorkspaces } = require("../services/legacyLeadWorkspace");
const { requireOwnLeadVisibility } = require("../middleware/leadVisibility");
const { loadFollowUpPermissions, requireFollowUpPermission } = require("../middleware/followUpPermissions");
router.use(authMiddleware, loadFollowUpPermissions);
router.get("/management-permissions", (req, res) => res.json({ success: true, data: req.followUpPermissions }));

// Protected Follow-Up APIs
router.post("/", requireFollowUpPermission("create"), ensureLegacyWorkspaces, requireOwnLeadVisibility, createFollowUp);
router.get("/", requireFollowUpPermission("view"), ensureLegacyWorkspaces, requireOwnLeadVisibility, getAllFollowUps);
router.get("/:id", requireFollowUpPermission("view"), ensureLegacyWorkspaces, requireOwnLeadVisibility, getSingleFollowUp);
router.put("/:id", requireFollowUpPermission("update"), ensureLegacyWorkspaces, requireOwnLeadVisibility, updateFollowUp);

module.exports = router;
