const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const upload = require("../middleware/uploadMiddleware");
const { loadAssignmentAccess } = require("../services/leadAssignmentPermissions");
const {
  importLeads,
  downloadTemplate,
  getImportHistory,
} = require("../controllers/leadImportController");

const router = express.Router();
const uploadFile = upload.single("file");

const loadImportAccess = async (req, res, next) => {
  try {
    const actor = await loadAssignmentAccess(req.user?.id);
    if (!actor) return res.status(403).json({ success: false, message: "Account is inactive or unavailable" });
    req.user = { id: actor.id, role: actor.role };
    req.canImportLeads = actor.admin || actor.permissions?.["leads:import"] === true;
    next();
  } catch { return res.status(500).json({ success: false, message: "Unable to verify account" }); }
};
const requireImportAccess = (req, res, next) => req.canImportLeads ? next() : res.status(403).json({ success: false, message: "Lead import permission required" });

router.use(authMiddleware, loadImportAccess);
router.get("/permission", (req, res) => res.json({ success: true, data: { role: req.user.role, import: req.canImportLeads } }));

router.post("/", requireImportAccess, (req, res, next) => {
  uploadFile(req, res, (error) => {
    if (error) {
      const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
      return res.status(status).json({ success: false, message: error.message });
    }
    next();
  });
}, importLeads);

router.get("/template", requireImportAccess, downloadTemplate);
router.get("/history", requireImportAccess, getImportHistory);

module.exports = router;
