
const express = require("express");
const router = express.Router();

const {
  createFollowUp,
  getAllFollowUps,
  getSingleFollowUp,
  updateFollowUp,
} = require("../controllers/followUpController");

const authMiddleware = require("../middleware/authMiddleware");

// Protected Follow-Up APIs
router.post("/", authMiddleware, createFollowUp);
router.get("/", authMiddleware, getAllFollowUps);
router.get("/:id", authMiddleware, getSingleFollowUp);
router.put("/:id", authMiddleware, updateFollowUp);

module.exports = router;
