const express = require("express");
const mongoose = require("mongoose");
const authMiddleware = require("../middleware/authMiddleware");
const User = require("../models/User");
const { createQuotation, getAllQuotations, getQuotationById, downloadQuotationPdf, updateQuotation, approveQuotation, rejectQuotation, deleteQuotation } = require("../controllers/quotationController");
const { ensureLegacyWorkspaces } = require("../services/legacyLeadWorkspace");
const { requireOwnLeadVisibility } = require("../middleware/leadVisibility");
const { loadAssignmentAccess } = require("../services/leadAssignmentPermissions");
const { loadLeadVisibility } = require("../services/leadVisibility");

const router = express.Router();

router.use(authMiddleware, async (req, res, next) => {
  if (!mongoose.isObjectIdOrHexString(req.user?.id)) {
    return res.status(401).json({ success: false, message: "Invalid account" });
  }
  try {
    const user = await User.findOne({ _id: req.user.id, isActive: true }).select("role").lean();
    if (!user) return res.status(403).json({ success: false, message: "Account is inactive or unavailable" });
    req.user = { id: user._id, role: user.role };
    next();
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to verify account" });
  }
});
async function loadQuotationPermissions(req, res, next) {
  try {
    const access = await loadAssignmentAccess(req.user.id);
    if (!access) return res.status(403).json({ success: false, message: "Account is inactive or unavailable" });
    req.user = { id: access.id, role: access.role };
    req.quotationPermissions = {
      role: access.role,
      addEstimates: access.admin || access.permissions?.["quotations:addEstimates"] === true,
      reviewEstimates: access.admin || access.permissions?.["quotations:reviewEstimates"] === true,
    };
    next();
  } catch {
    return res.status(500).json({ success: false, message: "Unable to verify quotation permissions" });
  }
}

function requireQuotationPermission(name) {
  return (req, res, next) => req.quotationPermissions?.[name] ? next() : res.status(403).json({ success: false, message: "Quotation permission required" });
}

router.get("/management-permissions", loadQuotationPermissions, (req, res) => res.json({ success: true, data: req.quotationPermissions }));
const visibleWorkspace = [ensureLegacyWorkspaces, requireOwnLeadVisibility];
const addAccess = [loadQuotationPermissions, requireQuotationPermission("addEstimates")];
const reviewAccess = [loadQuotationPermissions, requireQuotationPermission("reviewEstimates")];
async function requireReviewVisibility(req, res, next) {
  try {
    const visibility = await loadLeadVisibility(req.user.id);
    if (!visibility) return res.status(403).json({ success: false, message: "Account is inactive or unavailable" });
    req.user = { ...req.user, id: visibility.actor._id, role: visibility.actor.role };
    const own = visibility.all || visibility.assigneeIds.some(id => String(id) === String(visibility.actor._id));
    req.teamQuotationReview = req.user.role === "Team Leader" && req.quotationPermissions?.reviewEstimates === true && (visibility.team || visibility.all);
    if (!own && !req.teamQuotationReview) return res.status(403).json({ success: false, message: "Lead visibility required" });
    next();
  } catch { return res.status(500).json({ success: false, message: "Unable to verify lead visibility" }); }
}
const reviewWorkspace = [ensureLegacyWorkspaces, requireReviewVisibility];

router.post("/", ...addAccess, ...visibleWorkspace, createQuotation);
router.get("/", loadQuotationPermissions, ...reviewWorkspace, getAllQuotations);
router.get("/:id/pdf", loadQuotationPermissions, ...reviewWorkspace, downloadQuotationPdf);
router.get("/:id", loadQuotationPermissions, ...reviewWorkspace, getQuotationById);
router.put("/:id", ...addAccess, ...visibleWorkspace, updateQuotation);
router.patch("/:id/approve", ...reviewAccess, ...reviewWorkspace, approveQuotation);
router.patch("/:id/reject", ...reviewAccess, ...reviewWorkspace, rejectQuotation);
router.delete("/:id", ...visibleWorkspace, deleteQuotation);

module.exports = router;
