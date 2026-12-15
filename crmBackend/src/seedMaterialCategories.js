const mongoose = require("mongoose");
const MaterialCategory = require("./models/MaterialCategory");
const MaterialSubcategory = require("./models/MaterialSubcategory");
const User = require("./models/User");
const { ensureMeasurementConfiguration } = require("./services/measurementConfigurationDefaults");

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

const normalize = (value) => value.trim().toLowerCase();
async function main() {
  require("dotenv").config();
  const userId = process.argv[2];
  if (!process.env.MONGO_URI || !mongoose.isObjectIdOrHexString(userId)) throw new Error("Set MONGO_URI and provide an active Admin user ID as the first argument");
  await mongoose.connect(process.env.MONGO_URI);
  if (!await User.exists({ _id: userId, role: "Admin", isActive: true })) throw new Error("An active Admin user ID is required");
  let createdCategories = 0, createdSubcategories = 0;
  for (const [name, names] of Object.entries(categories)) {
    const allCategories = await MaterialCategory.find();
    const matches = allCategories.filter((item) => normalize(item.categoryName) === normalize(name));
    if (matches.length > 1) throw new Error(`Ambiguous category name: ${name}; resolve duplicates before retrying`);
    const category = matches[0] || await MaterialCategory.create({ categoryName: name, createdBy: userId });
    if (!matches.length) createdCategories++;
    for (const subName of names) {
      const allSubs = await MaterialSubcategory.find({ categoryId: category._id });
      const subMatches = allSubs.filter((item) => normalize(item.subcategoryName) === normalize(subName));
      if (subMatches.length > 1) throw new Error(`Ambiguous subcategory name: ${name} / ${subName}; resolve duplicates before retrying`);
      const sub = subMatches[0] || await MaterialSubcategory.create({ categoryId: category._id, subcategoryName: subName, createdBy: userId });
      if (!subMatches.length) createdSubcategories++;
      // Also repairs an interrupted earlier run without replacing any existing configuration.
      await ensureMeasurementConfiguration(sub, name, userId);
    }
  }
  console.log(`Created ${createdCategories} categories and ${createdSubcategories} subcategories.`);
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
