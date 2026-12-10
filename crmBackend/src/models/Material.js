const mongoose = require("mongoose");
const MaterialCounter = require("./MaterialCounter");

const categories = {
  "Board & Panel Materials": ["Plywood", "MDF", "HDHMR", "HDF", "Particle Board", "Block Board", "WPC Board", "PVC Board"],
  "Surface Finishing Materials": ["Laminate", "Acrylic Sheet", "Veneer", "PU Polish", "Duco Paint", "PVC Laminate", "Membrane Finish", "Edge Banding"],
  "Hardware & Accessories": ["Hinges", "Drawer Channels", "Handles", "Tandem Box", "Kitchen Baskets", "Locks", "Screws", "Hydraulic Fittings"],
  "Stone & Countertop": ["Marble", "Granite", "Quartz", "Artificial Marble", "Solid Surface", "Countertop Slabs"],
  "False Ceiling Materials": ["Gypsum Board", "POP", "Metal Framework", "PVC Ceiling Panel", "Ceiling Channels"],
  "Flooring Materials": ["Wooden Flooring", "Vinyl Flooring", "Laminate Flooring", "Tiles", "Marble Flooring", "Carpet"],
  "Electrical Materials": ["Wires", "Switches", "Sockets", "LED Lights", "Spotlights", "Profile Lights", "LED Strips"],
  "Glass & Mirror": ["Toughened Glass", "Clear Glass", "Frosted Glass", "Mirror", "Decorative Glass", "Aluminium Profiles"],
  "Furniture & Upholstery": ["Fabric", "Leatherette", "Foam", "Wooden Frames", "Sofa Accessories", "Furniture Legs"],
  "Civil & Paint Materials": ["Cement", "Wall Putty", "Primer", "Paint", "Tile Adhesive", "Grout", "Waterproofing"],
  "Decorative Materials": ["Wall Panels", "Wallpapers", "Louvers", "Decorative Sheets", "Mouldings"],
  "Doors & Windows": ["Flush Doors", "Wooden Doors", "Aluminium Windows", "UPVC Windows", "Door Frames"],
  "Plumbing Materials": ["Pipes", "Faucets", "Washbasins", "Bathroom Fittings", "Shower Accessories"],
  "Curtains & Blinds": ["Curtains", "Roller Blinds", "Roman Blinds", "Curtain Rods", "Tracks"],
  "Miscellaneous Materials": ["Other Interior Materials"],
};

const materialSchema = new mongoose.Schema(
  {
    materialId: { type: String, unique: true, immutable: true },
    materialName: { type: String, required: [true, "Material name is required"], trim: true },
    materialCategory: { type: String, required: [true, "Material category is required"], enum: Object.keys(categories) },
    materialSubcategory: {
      type: String,
      validate: {
        validator(value) {
          return value == null || value === "" || categories[this.materialCategory]?.includes(value);
        },
        message: "Subcategory must belong to the selected material category",
      },
    },
    brandName: { type: String, trim: true },
    manufacturer: { type: String, trim: true },
    thickness: { type: String, trim: true },
    length: Number,
    width: Number,
    unitOfMeasurement: {
      type: String,
      required: [true, "Unit of measurement is required"],
      enum: ["Sq.ft", "Sq.m", "Rft", "Nos", "Set", "Pcs", "Kg", "Gm", "Ltr", "Box", "Roll", "Sheet", "Bundle", "Pair", "Cft"],
    },
    purchasePrice: { type: Number, required: [true, "Purchase price is required"], min: 0 },
    sellingPrice: { type: Number, required: [true, "Selling price is required"], min: 0 },
    gstRate: Number,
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
