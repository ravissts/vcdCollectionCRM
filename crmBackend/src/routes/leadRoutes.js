
const express = require("express");
const router = express.Router();

const {
  createLead,
  getAllLeads,
  getSingleLead,
  updateLead,
  bulkAssignLeads,
  deleteLead,
} = require("../controllers/leadController");

const authMiddleware = require("../middleware/authMiddleware");

// Protected Lead APIs
router.post("/", authMiddleware, createLead);
router.get("/", authMiddleware, getAllLeads);
router.put("/bulk-assignment", authMiddleware, bulkAssignLeads);
// GET Single Lead
router.get("/:id", authMiddleware, getSingleLead);
// PUT /api/leads/:id
router.put("/:id", authMiddleware, updateLead);
// DELETE /api/leads/:id
router.delete("/:id", authMiddleware, deleteLead);

module.exports = router;
