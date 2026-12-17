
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
router.use(authMiddleware, ensureLegacyWorkspaces);

// Protected Follow-Up APIs
router.post("/", createFollowUp);
router.get("/", getAllFollowUps);
router.get("/:id", getSingleFollowUp);
router.put("/:id", updateFollowUp);

module.exports = router;
