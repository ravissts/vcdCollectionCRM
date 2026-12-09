const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const {
  getAllRoles,
  getRole,
  createRole,
  updateRole,
  updateRoleStatus,
} = require("../controllers/roleController");

const router = express.Router();

router.use(authMiddleware);
router.get("/", getAllRoles);
router.get("/:id", getRole);
router.post("/", createRole);
router.put("/:id", updateRole);
router.patch("/:id/status", updateRoleStatus);

module.exports = router;
