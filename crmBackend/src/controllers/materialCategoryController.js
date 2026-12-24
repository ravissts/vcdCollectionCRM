
const MaterialCategory = require("../models/MaterialCategory");
const MaterialSubcategory = require("../models/MaterialSubcategory");
const MeasurementConfiguration = require("../models/MeasurementConfiguration");
const Material = require("../models/Material");
const { ensureMeasurementConfiguration } = require("../services/measurementConfigurationDefaults");
const { allowedMeasurementUnits, resolveMeasurementConfiguration, resolveSubcategoryConfiguration } = require("../services/measurementConfigurationResolver");

const isAdmin = (req, res) => {
  if (req.user?.role !== "Admin") {
    res.status(403).json({
      success: false,
      message: "Only Admin can perform this action.",
    });
    return false;
  }
  return true;
};

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function validateTranslations(value) {
  if (value === undefined) return true;
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.entries(value).every(([field, text]) => ["categoryName", "description"].includes(field) &&
    text && typeof text === "object" && !Array.isArray(text) &&
    Object.entries(text).every(([language, item]) => language === "zhCN" && typeof item === "string"));
}

function localizeCategory(category, language) {
  const chinese = /^zh(?:-CN)?(?:\s*[,;]|$)/i.test(language || "");
  return { ...category,
    displayName: (chinese && category.translations?.categoryName?.zhCN?.trim()) || category.categoryName,
    displayDescription: (chinese && category.translations?.description?.zhCN?.trim()) || category.description || "",
  };
}

// ================= CATEGORY =================

// Create category
exports.createCategory = async (req, res) => {
  try {
    if (!isAdmin(req, res)) return;

    const { categoryName, description, translations } = req.body;
    if (!validateTranslations(translations)) return res.status(400).json({ success: false, message: "Invalid category translations." });

    if (!categoryName?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Category name is required.",
      });
    }

    const existing = await MaterialCategory.findOne({
      categoryName: {
        $regex: `^${escapeRegex(categoryName.trim())}$`,
        $options: "i",
      },
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "Category already exists.",
      });
    }

    const category = await MaterialCategory.create({
      categoryName: categoryName.trim(),
      description,
      translations,
      createdBy: req.user.id,
    });

    return res.status(201).json({
      success: true,
      message: "Category created successfully.",
      data: category,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Get all categories
exports.getCategories = async (req, res) => {
  try {
    const filter = {};

    if (req.query.status) {
      filter.status = req.query.status;
    }

    const categories = await MaterialCategory.find(filter)
      .sort({ categoryName: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: categories.length,
      data: categories.map((category) => localizeCategory(category, req.headers?.["accept-language"])),
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Update category
exports.updateCategory = async (req, res) => {
  try {
    if (!isAdmin(req, res)) return;

    const { categoryName, description, translations } = req.body;
    if (!validateTranslations(translations)) return res.status(400).json({ success: false, message: "Invalid category translations." });

    const category = await MaterialCategory.findById(req.params.id);

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Category not found.",
      });
    }

    if (categoryName !== undefined) {
      if (!categoryName.trim()) {
        return res.status(400).json({
          success: false,
          message: "Category name cannot be empty.",
        });
      }

      const duplicate = await MaterialCategory.findOne({
        _id: { $ne: category._id },
        categoryName: {
          $regex: `^${escapeRegex(categoryName.trim())}$`,
          $options: "i",
        },
      });

      if (duplicate) {
        return res.status(409).json({
          success: false,
          message: "Category name already exists.",
        });
      }

      category.categoryName = categoryName.trim();
    }

    if (description !== undefined) {
      category.description = description;
    }

    if (translations) {
      for (const field of ["categoryName", "description"]) {
        if (Object.hasOwn(translations[field] || {}, "zhCN")) category.set(`translations.${field}.zhCN`, translations[field].zhCN.trim());
      }
    }

    await category.save();

    return res.status(200).json({
      success: true,
      message: "Category updated successfully.",
      data: category,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Activate / Deactivate category
exports.updateCategoryStatus = async (req, res) => {
  try {
    if (!isAdmin(req, res)) return;

    const { status } = req.body;

    if (!["Active", "Inactive"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be Active or Inactive.",
      });
    }

    const category = await MaterialCategory.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true, runValidators: true }
    );

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Category not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: `Category ${status.toLowerCase()} successfully.`,
      data: category,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Permanently delete category only when unused
exports.deleteCategory = async (req, res) => {
  try {
    if (!isAdmin(req, res)) return;

    const category = await MaterialCategory.findById(req.params.id);

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Category not found.",
      });
    }

    const subcategoryExists = await MaterialSubcategory.exists({
      categoryId: category._id,
    });

    const materialExists = await Material.exists({
      materialCategory: category.categoryName,
    });

    if (subcategoryExists || materialExists) {
      return res.status(409).json({
        success: false,
        message:
          "Category cannot be deleted because subcategories or materials are linked to it. Deactivate it instead.",
      });
    }

    await category.deleteOne();

    return res.status(200).json({
      success: true,
      message: "Category deleted successfully.",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ================= SUBCATEGORY =================

// Create subcategory
exports.createSubcategory = async (req, res) => {
  try {
    if (!isAdmin(req, res)) return;

    const { subcategoryName, description } = req.body;

    if (!subcategoryName?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Subcategory name is required.",
      });
    }

    const category = await MaterialCategory.findById(req.params.id);

    if (!category || category.status !== "Active") {
      return res.status(404).json({
        success: false,
        message: "Active category not found.",
      });
    }

    const duplicate = await MaterialSubcategory.findOne({
      categoryId: category._id,
      subcategoryName: {
        $regex: `^${escapeRegex(subcategoryName.trim())}$`,
        $options: "i",
      },
    });

    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: "Subcategory already exists in this category.",
      });
    }

    const subcategory = await MaterialSubcategory.create({
      categoryId: category._id,
      subcategoryName: subcategoryName.trim(),
      description,
      createdBy: req.user.id,
    });

    try {
      await ensureMeasurementConfiguration(subcategory, category.categoryName, req.user.id);
    } catch (error) {
      await subcategory.deleteOne();
      throw error;
    }

    return res.status(201).json({
      success: true,
      message: "Subcategory created successfully.",
      data: subcategory,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Get subcategories of a category
exports.getSubcategories = async (req, res) => {
  try {
    const category = await MaterialCategory.findById(req.params.id);

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Category not found.",
      });
    }

    const filter = { categoryId: category._id };

    if (req.query.status) {
      filter.status = req.query.status;
    }

    const subcategories = await MaterialSubcategory.find(filter)
      .populate("categoryId", "categoryName status")
      .sort({ subcategoryName: 1 });

    return res.status(200).json({
      success: true,
      count: subcategories.length,
      data: subcategories,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Update subcategory
exports.updateSubcategory = async (req, res) => {
  try {
    if (!isAdmin(req, res)) return;

    const { subcategoryName, description } = req.body;

    const subcategory = await MaterialSubcategory.findById(
      req.params.id
    );

    if (!subcategory) {
      return res.status(404).json({
        success: false,
        message: "Subcategory not found.",
      });
    }

    if (subcategoryName !== undefined) {
      if (!subcategoryName.trim()) {
        return res.status(400).json({
          success: false,
          message: "Subcategory name cannot be empty.",
        });
      }

      const duplicate = await MaterialSubcategory.findOne({
        _id: { $ne: subcategory._id },
        categoryId: subcategory.categoryId,
        subcategoryName: {
          $regex: `^${escapeRegex(subcategoryName.trim())}$`,
          $options: "i",
        },
      });

      if (duplicate) {
        return res.status(409).json({
          success: false,
          message: "Subcategory already exists in this category.",
        });
      }

      subcategory.subcategoryName = subcategoryName.trim();
    }

    if (description !== undefined) {
      subcategory.description = description;
    }

    await subcategory.save();

    return res.status(200).json({
      success: true,
      message: "Subcategory updated successfully.",
      data: subcategory,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Activate / Deactivate subcategory
exports.updateSubcategoryStatus = async (req, res) => {
  try {
    if (!isAdmin(req, res)) return;

    const { status } = req.body;

    if (!["Active", "Inactive"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be Active or Inactive.",
      });
    }

    const subcategory = await MaterialSubcategory.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true, runValidators: true }
    );

    if (!subcategory) {
      return res.status(404).json({
        success: false,
        message: "Subcategory not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: `Subcategory ${status.toLowerCase()} successfully.`,
      data: subcategory,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Permanently delete subcategory only when unused
exports.deleteSubcategory = async (req, res) => {
  try {
    if (!isAdmin(req, res)) return;

    const subcategory = await MaterialSubcategory.findById(
      req.params.id
    );

    if (!subcategory) {
      return res.status(404).json({
        success: false,
        message: "Subcategory not found.",
      });
    }

    const [category, materialExists] = await Promise.all([
      MaterialCategory.findById(subcategory.categoryId),
      Material.exists({
        materialCategory: (
          await MaterialCategory.findById(subcategory.categoryId)
        )?.categoryName,
        materialSubcategory: subcategory.subcategoryName,
      }),
    ]);

    if (materialExists) {
      return res.status(409).json({
        success: false,
        message:
          "Subcategory is linked to existing materials. Deactivate it instead.",
      });
    }

    await MeasurementConfiguration.deleteOne({
      subcategoryId: subcategory._id,
    });

    await subcategory.deleteOne();

    return res.status(200).json({
      success: true,
      message: "Subcategory deleted successfully.",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ================= MEASUREMENT CONFIGURATION =================

// Explicit, repeatable admin operation for subcategories created before defaults existed.
exports.backfillMeasurementConfigurations = async (req, res) => {
  try {
    if (!req.settingsManage && !isAdmin(req, res)) return;
    let created = 0;
    let skipped = 0;
    const subcategories = MaterialSubcategory.find().populate("categoryId", "categoryName").cursor();
    for await (const subcategory of subcategories) {
      if (!subcategory.categoryId) { skipped++; continue; }
      const result = await ensureMeasurementConfiguration(subcategory, subcategory.categoryId.categoryName, req.user.id);
      if (result?.upsertedCount) created++;
      else skipped++;
    }
    return res.status(200).json({ success: true, data: { created, skipped } });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.saveMeasurementConfiguration = async (req, res) => {
  try {
    if (!req.settingsManage && !isAdmin(req, res)) return;

    const {
      measurementType,
      fields,
      formula,
      resultUnit,
      isActive,
      materialUnit,
      allowUnitTemplateFallback,
    } = req.body;

    if (allowUnitTemplateFallback !== undefined && typeof allowUnitTemplateFallback !== "boolean") {
      return res.status(400).json({ success: false, message: "Template fallback must be a boolean." });
    }

    const allowedTypes = [
      "AREA",
      "LENGTH",
      "VOLUME",
      "QUANTITY",
      "CUSTOM",
    ];

    if (!allowedTypes.includes(measurementType)) {
      return res.status(400).json({
        success: false,
        message: "Invalid measurement type.",
      });
    }

    if (!Array.isArray(fields) || fields.length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one measurement field is required.",
      });
    }

    if (!formula?.trim() || !resultUnit?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Formula and result unit are required.",
      });
    }

    const subcategory = await MaterialSubcategory.findById(
      req.params.id
    );

    if (!subcategory || subcategory.status !== "Active") {
      return res.status(404).json({
        success: false,
        message: "Active subcategory not found.",
      });
    }

    const fieldKeys = new Set();

    for (const field of fields) {
      if (
        !field.fieldKey?.trim() ||
        !field.label?.trim() ||
        field.dataType !== "Number"
      ) {
        return res.status(400).json({
          success: false,
          message: "Every field needs a key, label and Number data type.",
        });
      }

      const key = field.fieldKey.trim();

      if (fieldKeys.has(key)) {
        return res.status(400).json({
          success: false,
          message: `Duplicate measurement field: ${key}`,
        });
      }

      fieldKeys.add(key);

      if (
        field.min !== undefined &&
        field.max !== undefined &&
        field.max !== null &&
        Number(field.max) < Number(field.min)
      ) {
        return res.status(400).json({
          success: false,
          message: `Maximum value cannot be less than minimum for ${key}.`,
        });
      }
    }

    if (materialUnit !== undefined && !Material.schema.path("unitOfMeasurement").enumValues.includes(materialUnit)) {
      return res.status(400).json({ success: false, message: "Invalid material unit." });
    }
    if (materialUnit !== undefined) {
      const existing = await MeasurementConfiguration.findOne({ subcategoryId: subcategory._id });
      if (!existing) return res.status(404).json({ success: false, message: "Base measurement configuration not found." });
      if (allowUnitTemplateFallback !== undefined) existing.allowUnitTemplateFallback = allowUnitTemplateFallback;
      existing.set(`unitConfigurations.${materialUnit.replace(/\./g, "\uFF0E")}`, { measurementType, fields, formula: formula.trim(), resultUnit: resultUnit.trim(), isActive: isActive ?? true });
      await existing.save();
      return res.status(200).json({ success: true, message: "Measurement configuration saved successfully.", data: existing });
    }

    const configuration =
      await MeasurementConfiguration.findOneAndUpdate(
        { subcategoryId: subcategory._id },
        {
          subcategoryId: subcategory._id,
          measurementType,
          fields,
          formula: formula.trim(),
          resultUnit: resultUnit.trim(),
          isActive: isActive ?? true,
          ...(allowUnitTemplateFallback !== undefined ? { allowUnitTemplateFallback } : {}),
          createdBy: req.user.id,
        },
        {
          new: true,
          upsert: true,
          runValidators: true,
          setDefaultsOnInsert: true,
        }
      );

    return res.status(200).json({
      success: true,
      message: "Measurement configuration saved successfully.",
      data: configuration,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

exports.getMeasurementConfiguration = async (req, res) => {
  try {
    if (req.query.unit !== undefined && typeof req.query.unit !== "string") return res.status(400).json({ success: false, message: "Invalid material unit." });
    const subcategory = await MaterialSubcategory.findById(
      req.params.id
    );

    if (!subcategory) {
      return res.status(404).json({
        success: false,
        message: "Subcategory not found.",
      });
    }

    const configuration =
      await MeasurementConfiguration.findOne({
        subcategoryId: subcategory._id,
      });

    return res.status(200).json({
      success: true,
      data: configuration,
      subcategoryResolved: resolveSubcategoryConfiguration(configuration),
      allowedUnits: allowedMeasurementUnits(configuration),
      unitOptions: Material.schema.path("unitOfMeasurement").enumValues,
      ...(req.query.unit ? { resolved: resolveMeasurementConfiguration(configuration, req.query.unit) } : {}),
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

exports.getMeasurementConfigurationById = async (req, res) => {
  try {
    const configuration = await MeasurementConfiguration.findById(req.params.id);
    if (!configuration) return res.status(404).json({ success: false, message: "Measurement configuration not found." });
    return res.status(200).json({ success: true, data: configuration });
  } catch (error) {
    if (error.name === "CastError") return res.status(400).json({ success: false, message: "Invalid measurement configuration ID." });
    return res.status(500).json({ success: false, message: error.message });
  }
};
