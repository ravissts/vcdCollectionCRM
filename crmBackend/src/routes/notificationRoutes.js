const express = require("express");
const mongoose = require("mongoose");
const auth = require("../middleware/authMiddleware");
const User = require("../models/User");
const controller = require("../controllers/notificationController");
const { ensureLegacyWorkspaces } = require("../services/legacyLeadWorkspace");
const router = express.Router();

router.use(auth, async (req, res, next) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.user?.id)) return res.status(401).json({ success: false, message: "Invalid account" });
    const user = await User.findOne({ _id: req.user.id, isActive: true }).select("role").lean();
    if (!user || !["Admin", "Sales Executive"].includes(user.role)) return res.status(403).json({ success: false, message: "Access denied" });
    req.user = { id: user._id, role: user.role };
    return next();
  } catch { return res.status(500).json({ success: false, message: "Unable to verify account" }); }
});
router.use(ensureLegacyWorkspaces);
router.get("/", controller.list);
router.patch("/read-all", controller.markAllRead);
router.patch("/:id/read", controller.markRead);
router.delete("/:id", controller.remove);
module.exports = router;
