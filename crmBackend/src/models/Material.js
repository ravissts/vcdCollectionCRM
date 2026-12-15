const mongoose = require("mongoose");
const MaterialCounter = require("./MaterialCounter");

const materialSchema = new mongoose.Schema(
  {
    materialId: { type: String, unique: true, immutable: true },
    materialName: { type: String, required: [true, "Material name is required"], trim: true },
    materialCategory: { type: String, required: [true, "Material category is required"], trim: true },
    materialSubcategory: {
      type: String,
      trim: true,
    },
    brandName: { type: String, trim: true },
    manufacturer: { type: String, trim: true },
    thickness: { type: String, trim: true },
    length: Number,
    width: Number,
    height: Number,
    calculationMethod: { type: String, enum: ["AREA", "VOLUME", "FIXED"] },
    dimensionUnit: { type: String, enum: ["MM", "CM", "Inches", "Feet"] },
    measurementValues: { type: Map, of: Number, default: undefined },
    calculatedMeasurement: { type: Number },
    measurementResultUnit: { type: String, trim: true },
    measurementConfiguration: { type: mongoose.Schema.Types.ObjectId, ref: "MeasurementConfiguration" },
    unitOfMeasurement: {
      type: String,
      required: [true, "Unit of measurement is required"],
      enum: ["Sq.ft", "Sq.m", "Rft", "Nos", "Set", "Pcs", "Kg", "Gm", "Ltr", "Bag", "Box", "Roll", "Sheet", "Bundle", "Pair", "Cft", "Cu.m", "Point", "Job"],
    },
    purchasePrice: { type: Number, required: [true, "Purchase price is required"], min: 0 },
    sellingPrice: { type: Number, min: 0 },
    profitMarkup: { type: Number, min: 0, default: 0 },
    gstRate: { type: Number, min: 0 },
    materialStatus: { type: String, required: true, enum: ["Active", "Inactive"], default: "Active" },
    specifications: { type: Map, of: mongoose.Schema.Types.Mixed, default: () => ({}) },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

materialSchema.pre("save", async function () {
  if (this.isNew) {
    const counter = await MaterialCounter.findOneAndUpdate(
      { _id: "materialId" },
      { $inc: { sequence: 1 } },
      { upsert: true, returnDocument: "after", session: this.$session() }
    );
    this.materialId = `MAT-${String(counter.sequence).padStart(5, "0")}`;
  }
});

module.exports = mongoose.model("Material", materialSchema);
