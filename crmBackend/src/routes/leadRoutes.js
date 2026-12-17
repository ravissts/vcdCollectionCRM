
const express = require("express");
const router = express.Router();

const {
  createLead,
  getAllLeads,
  getTeamLeads,
  getSingleLead,
  updateLead,
  updateLeadFromDrawer,
  getDrawerAssignees,
  bulkAssignLeads,
  deleteLead,
  getLeadActivities,
} = require("../controllers/leadController");

const authMiddleware = require("../middleware/authMiddleware");
const User = require("../models/User");
const mongoose = require("mongoose");

router.use(authMiddleware, async (req, res, next) => {
  if (!mongoose.isObjectIdOrHexString(req.user?.id)) {
    return res.status(401).json({ success: false, message: "Invalid account" });
  }

  const user = await User.findOne({ _id: req.user.id, isActive: true })
    .select("role")
    .lean();

  if (!user) {
    return res.status(403).json({ success: false, message: "Account is inactive or unavailable" });
  }

  req.user = { id: user._id, role: user.role };
  next();
});

// Protected Lead APIs
router.post("/", createLead);
router.get("/", getAllLeads);
router.get("/team", getTeamLeads);
router.put("/bulk-assignment", bulkAssignLeads);

// Lead Activity API
router.get("/:id/activities", getLeadActivities);
router.put("/:id/drawer", updateLeadFromDrawer);
router.get("/:id/drawer/assignees", getDrawerAssignees);

// GET Single Lead
router.get("/:id", getSingleLead);

// PUT /api/leads/:id
router.put("/:id", updateLead);

// DELETE /api/leads/:id
router.delete("/:id", deleteLead);

module.exports = router;
