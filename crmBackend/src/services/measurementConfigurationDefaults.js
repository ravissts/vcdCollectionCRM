const MeasurementConfiguration = require("../models/MeasurementConfiguration");
const { getMeasurementTemplate } = require("./measurementTemplates");
async function ensureMeasurementConfiguration(subcategory, categoryName, userId) {
  try {
    return await MeasurementConfiguration.updateOne(
      { subcategoryId: subcategory._id },
      { $setOnInsert: { subcategoryId: subcategory._id, ...getMeasurementTemplate(categoryName, subcategory.subcategoryName), createdBy: userId, createdAt: new Date(), updatedAt: new Date() } },
      { upsert: true, runValidators: true, timestamps: false }
    );
  } catch (error) {
    if (error.code === 11000 && await MeasurementConfiguration.exists({ subcategoryId: subcategory._id })) return null;
    throw error;
  }
}
module.exports = { ensureMeasurementConfiguration };
