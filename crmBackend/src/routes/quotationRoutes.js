const express = require("express");
const mongoose = require("mongoose");
const authMiddleware = require("../middleware/authMiddleware");
const User = require("../models/User");
const { createQuotation, getAllQuotations, getQuotationById, downloadQuotationPdf, updateQuotation, approveQuotation, rejectQuotation, deleteQuotation } = require("../controllers/quotationController");
const { ensureLegacyWorkspaces } = require("../services/legacyLeadWorkspace");

const router = express.Router();

router.use(authMiddleware, async (req, res, next) => {
  if (!mongoose.isObjectIdOrHexString(req.user?.id)) {
    return res.status(401).json({ success: false, message: "Invalid account" });
  }
  try {
    const user = await User.findOne({ _id: req.user.id, isActive: true }).select("role").lean();
    if (!user) return res.status(403).json({ success: false, message: "Account is inactive or unavailable" });
    req.user = { id: user._id, role: user.role };
    next();
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to verify account" });
  }
});
router.use(ensureLegacyWorkspaces);

router.post("/", createQuotation);
router.get("/", getAllQuotations);
router.get("/:id/pdf", downloadQuotationPdf);
router.get("/:id", getQuotationById);
router.put("/:id", updateQuotation);
router.patch("/:id/approve", approveQuotation);
router.patch("/:id/reject", rejectQuotation);
router.delete("/:id", deleteQuotation);

module.exports = router;
