const express = require("express");
const router = express.Router();

const {
  createMaterial,
  getMaterialUnits,
  getAllMaterials,
  getMaterialById,
  updateMaterial,
  updateMaterialStatus,
  deleteMaterial,
} = require("../controllers/materialController");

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

router.post("/", createMaterial);
router.get("/", getAllMaterials);
router.get("/units", getMaterialUnits);
router.patch("/:id/status", updateMaterialStatus);
router.get("/:id", getMaterialById);
router.put("/:id", updateMaterial);
router.delete("/:id", deleteMaterial);

module.exports = router;
