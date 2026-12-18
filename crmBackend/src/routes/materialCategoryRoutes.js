
const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const User = require("../models/User");
const { loadAssignmentAccess } = require("../services/leadAssignmentPermissions");

const {
  createCategory,
  getCategories,
  updateCategory,
  updateCategoryStatus,
  deleteCategory,
  createSubcategory,
  getSubcategories,
  updateSubcategory,
  updateSubcategoryStatus,
  deleteSubcategory,
  saveMeasurementConfiguration,
  getMeasurementConfiguration,
  getMeasurementConfigurationById,
  backfillMeasurementConfigurations,
} = require("../controllers/materialCategoryController");

// Verify JWT and active user
router.use(authMiddleware);

router.use(async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id)
      .select("role isActive")
      .lean();

    if (!user || !user.isActive) {
      return res.status(403).json({
        success: false,
        message: "Your account is inactive or unavailable.",
      });
    }

    req.user = {
      id: user._id,
      role: user.role,
    };

    next();
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Unable to verify user permissions.",
    });
  }
});

// Category routes
router.post("/", createCategory);
router.get("/", getCategories);
router.put("/:id", updateCategory);
router.patch("/:id/status", updateCategoryStatus);
router.delete("/:id", deleteCategory);

// Subcategory routes
router.post("/:id/subcategories", createSubcategory);
router.get("/:id/subcategories", getSubcategories);
router.put("/subcategories/:id", updateSubcategory);
router.patch("/subcategories/:id/status", updateSubcategoryStatus);
router.delete("/subcategories/:id", deleteSubcategory);

// Measurement configuration routes
async function requireSettingsManage(req, res, next) {
  try {
    const actor = await loadAssignmentAccess(req.user.id);
    if (!actor) return res.status(403).json({ success: false, message: "Your account is inactive or unavailable." });
    if (!actor.admin && actor.permissions?.["settings:manage"] !== true) return res.status(403).json({ success: false, message: "Settings management permission required." });
    req.user = { id: actor.id, role: actor.role };
    req.settingsManage = true;
    next();
  } catch { return res.status(500).json({ success: false, message: "Unable to verify user permissions." }); }
}
router.get("/measurement-configurations/:id", getMeasurementConfigurationById);
router.post("/measurement-configurations/backfill", requireSettingsManage, backfillMeasurementConfigurations);
router.post(
  "/subcategories/:id/measurement-config",
  requireSettingsManage,
  saveMeasurementConfiguration
);

router.get(
  "/subcategories/:id/measurement-config",
  getMeasurementConfiguration
);

module.exports = router;
