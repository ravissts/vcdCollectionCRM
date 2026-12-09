export const projectTypes = [
  "Residential Interior Design",
  "Commercial Interior Design",
  "Wooden & Modular Furniture Work",
];

export const propertyTypes = ["Residential", "Commercial", "Office", "Villa", "Apartment", "Other"];

export const commonFields = [
  ["propertyName", "Property Name"],
  ["siteLocation", "Site Location", "textarea"],
  ["areaSqFt", "Total Area (Sq. Ft.)", "number"],
  ["numberOfFloors", "Number of Floors", "number"],
  ["projectScope", "Project Scope", "select", ["Full Interior", "Partial Interior"]],
  ["expectedCompletionDate", "Expected Completion Date", "date"],
  ["siteVisitRequired", "Site Visit Required", "boolean"],
  ["designRequired", "Design Required", "boolean"],
];

export const projectWorkFields = new Map([
  [projectTypes[0], [
    ["livingRoom", "Living Room"],
    ["masterBedroom", "Master Bedroom"],
    ["otherBedrooms", "Other Bedrooms", "countCheckbox"],
    ["modularKitchen", "Modular Kitchen"],
    ["diningArea", "Dining Area"],
    ["bathroom", "Bathroom", "countCheckbox"],
    ["wardrobe", "Wardrobe"],
    ["walkInWardrobe", "Walk-in Wardrobe"],
    ["tvUnit", "TV Unit"],
    ["falseCeiling", "False Ceiling"],
    ["flooring", "Flooring"],
    ["wallPanelling", "Wall Panelling"],
    ["lighting", "Lighting"],
    ["electricalWork", "Electrical Work"],
    ["painting", "Painting"],
    ["poojaUnit", "Pooja Unit"],
    ["balconyInterior", "Balcony Interior"],
    ["furnitureWork", "Furniture Work"],
  ]],
  [projectTypes[1], [
    ["receptionArea", "Reception Area"],
    ["waitingArea", "Waiting Area"],
    ["cabins", "Cabins", "countCheckbox"],
    ["conferenceRoom", "Conference Room"],
    ["workstations", "Workstations", "countCheckbox"],
    ["managerCabin", "Manager Cabin", "countCheckbox"],
    ["directorCabin", "Director Cabin", "countCheckbox"],
    ["meetingRoom", "Meeting Room", "countCheckbox"],
    ["pantry", "Pantry"],
    ["storageRoom", "Storage Room"],
    ["washroom", "Washroom", "countCheckbox"],
    ["falseCeiling", "False Ceiling"],
    ["flooring", "Flooring"],
    ["electricalWork", "Electrical Work"],
    ["lighting", "Lighting"],
    ["glassPartition", "Glass Partition"],
    ["wallPanelling", "Wall Panelling"],
    ["brandingAndSignage", "Branding & Signage"],
    ["hvacWork", "HVAC Work"],
    ["fireSafetyWork", "Fire Safety Work"],
  ]],
  [projectTypes[2], [
    ["kitchenCabinets", "Kitchen Cabinets"],
    ["wardrobe", "Wardrobe"],
    ["tvUnit", "TV Unit"],
    ["bedAndHeadboard", "Bed & Headboard"],
    ["woodenDoors", "Wooden Doors"],
    ["woodenPartitions", "Wooden Partitions"],
    ["wallPanelling", "Wall Panelling"],
    ["woodenCeiling", "Wooden Ceiling"],
    ["studyTable", "Study Table"],
    ["officeFurniture", "Office Furniture"],
    ["receptionCounter", "Reception Counter"],
    ["storageCabinets", "Storage Cabinets"],
    ["customFurniture", "Custom Furniture"],
  ]],
].map(([projectType, fields]) => [
  projectType,
  fields.map(([name, label, type = "checkbox"]) => [name, label, type]),
]));

export const requirementLabels = new Map(
  [...commonFields, ...[...projectWorkFields.values()].flat()].map(([name, label]) => [name, label]),
);
