
const mongoose = require("mongoose");

const materialSubcategorySchema = new mongoose.Schema(
  {
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MaterialCategory",
      required: true,
      index: true,
    },
    subcategoryName: {
      type: String,
      required: [true, "Subcategory name is required"],
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    status: {
      type: String,
      enum: ["Active", "Inactive"],
      default: "Active",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

materialSubcategorySchema.index(
  { categoryId: 1, subcategoryName: 1 },
  { unique: true }
);

module.exports = mongoose.model(
  "MaterialSubcategory",
  materialSubcategorySchema
);
