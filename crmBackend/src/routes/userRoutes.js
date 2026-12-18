
const express = require("express");
const router = express.Router();

const {
  createUser,
  getAllUsers,
  getSingleUser,
  updateUser,
  deleteUser,
  updateUserStatus,
} = require("../controllers/userController");

const authMiddleware = require("../middleware/authMiddleware");
const mongoose = require("mongoose");
const User = require("../models/User");
const Role = require("../models/Role");
const { localizeUserResponses } = require("../services/userMessageLocale");

router.use(localizeUserResponses);

async function loadUserManagementAccess(req, res, next) {
  if (!mongoose.isObjectIdOrHexString(req.user?.id)) {
    return res.status(403).json({ success: false, message: "Active account required" });
  }
  try {
    const actor = await User.findOne({ _id: req.user.id, isActive: true }).select("role").lean();
    if (!actor) return res.status(403).json({ success: false, message: "Active account required" });
    const role = actor.role === "Admin" ? null : await Role.findOne({ name: actor.role, isActive: true }).select("permissions").lean();
    req.canManageUsers = actor.role === "Admin" || role?.permissions?.["users:manage"] === true;
    req.user = { ...req.user, id: actor._id, role: actor.role };
    next();
  } catch {
    return res.status(500).json({ success: false, message: "Unable to verify account permissions" });
  }
}

function requireUserManagement(req, res, next) {
  if (!req.canManageUsers) return res.status(403).json({ success: false, message: "User management permission required" });
  next();
}

function preventNonAdminAdminAssignment(req, res, next) {
  if (req.user.role !== "Admin" && req.body?.role === "Admin") {
    return res.status(403).json({ success: false, message: "Only an Admin can assign the Admin role." });
  }
  next();
}

function preventSelfDeactivation(req, res, next) {
  if (Object.hasOwn(req.body ?? {}, "isActive") && mongoose.isObjectIdOrHexString(req.params.id) && String(req.params.id).toLowerCase() === String(req.user.id).toLowerCase()) {
    try {
      if (User.schema.path("isActive").cast(req.body.isActive) !== true) {
        return res.status(403).json({ success: false, message: "You cannot deactivate your own account." });
      }
    } catch {
      // Leave invalid values to the existing controller validation.
    }
  }
  next();
}

// Protected User APIs
router.post("/", authMiddleware, loadUserManagementAccess, requireUserManagement, preventNonAdminAdminAssignment, createUser);
router.get("/", authMiddleware, getAllUsers);
router.get("/management-permissions", authMiddleware, loadUserManagementAccess, (req, res) => res.json({ success: true, data: { role: req.user.role, manage: req.canManageUsers } }));
router.get("/:id", authMiddleware, getSingleUser);
router.put("/:id", authMiddleware, loadUserManagementAccess, requireUserManagement, preventNonAdminAdminAssignment, preventSelfDeactivation, updateUser);
router.delete("/:id", authMiddleware, loadUserManagementAccess, requireUserManagement, deleteUser);
router.patch("/:id/status", authMiddleware, loadUserManagementAccess, requireUserManagement, preventSelfDeactivation, updateUserStatus);

module.exports = router;
