
const mongoose = require("mongoose");

const measurementFieldSchema = new mongoose.Schema(
  {
    fieldKey: {
      type: String,
      required: true,
      trim: true,
    },
    label: {
      type: String,
      required: true,
      trim: true,
    },
    dataType: {
      type: String,
      enum: ["Number"],
      default: "Number",
    },
    unit: {
      type: String,
      trim: true,
      default: "",
    },
    required: {
      type: Boolean,
      default: false,
    },
    min: {
      type: Number,
      default: 0,
    },
    max: {
      type: Number,
      default: null,
    },
  },
  { _id: false }
);

const measurementConfigurationSchema = new mongoose.Schema(
  {
    subcategoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MaterialSubcategory",
      required: true,
      unique: true,
    },
    unitConfigurations: { type: Map, of: mongoose.Schema.Types.Mixed, default: undefined },
    allowUnitTemplateFallback: { type: Boolean, default: false },
    measurementType: {
      type: String,
      enum: ["AREA", "LENGTH", "VOLUME", "QUANTITY", "CUSTOM"],
      required: true,
    },
    fields: {
      type: [measurementFieldSchema],
      required: true,
      validate: {
        validator: (fields) => fields.length > 0,
        message: "At least one measurement field is required",
      },
    },
    formula: {
      type: String,
      required: true,
      trim: true,
    },
    resultUnit: {
      type: String,
      required: true,
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model(
  "MeasurementConfiguration",
  measurementConfigurationSchema
);
