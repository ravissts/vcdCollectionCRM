const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const upload = require("../middleware/uploadMiddleware");
const {
  importLeads,
  downloadTemplate,
  getImportHistory,
} = require("../controllers/leadImportController");

const router = express.Router();
const uploadFile = upload.single("file");

const requireAdmin = (req, res, next) => {
  if (req.user.role !== "Admin") {
    return res.status(403).json({ success: false, message: "Admin access required" });
  }
  next();
};

router.post("/", authMiddleware, requireAdmin, (req, res, next) => {
  uploadFile(req, res, (error) => {
    if (error) {
      const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
      return res.status(status).json({ success: false, message: error.message });
    }
    next();
  });
}, importLeads);

router.get("/template", authMiddleware, downloadTemplate);
router.get("/history", authMiddleware, requireAdmin, getImportHistory);

module.exports = router;
