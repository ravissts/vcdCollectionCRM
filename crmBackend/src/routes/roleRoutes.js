const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const mongoose = require("mongoose");
const User = require("../models/User");
const {
  getAllRoles,
  getRole,
  createRole,
  updateRole,
  updateRoleStatus,
} = require("../controllers/roleController");

const router = express.Router();

async function requireActiveAdmin(req, res, next) {
  if (!mongoose.isObjectIdOrHexString(req.user?.id)) return res.status(403).json({ success: false, message: "Admin access required" });
  try {
    const actor = await User.findOne({ _id: req.user.id, isActive: true }).select("role").lean();
    if (!actor || actor.role !== "Admin") return res.status(403).json({ success: false, message: "Admin access required" });
    req.user = { ...req.user, id: actor._id, role: actor.role };
    next();
  } catch {
    return res.status(500).json({ success: false, message: "Unable to verify account permissions" });
  }
}

router.use(authMiddleware);
router.get("/", getAllRoles);
router.get("/:id", getRole);
router.post("/", requireActiveAdmin, createRole);
router.put("/:id", requireActiveAdmin, updateRole);
router.patch("/:id/status", requireActiveAdmin, updateRoleStatus);

module.exports = router;
