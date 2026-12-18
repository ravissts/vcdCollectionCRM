
const mongoose = require("mongoose");

const leadSchema = new mongoose.Schema(
  {
    leadNumber: {
      type: String,
      unique: true,
    },

    customerName: {
      type: String,
      required: true,
      trim: true,
    },

    mobileNumber: {
      type: String,
      required: true,
      trim: true,
    },

    emailAddress: {
      type: String,
      trim: true,
      lowercase: true,
    },

    alternateContactNumber: {
      type: String,
      trim: true,
    },

    city: {
      type: String,
      trim: true,
    },

    propertyType: {
      type: String,
      enum: [
        "Residential",
        "Commercial",
        "Office",
        "Villa",
        "Apartment",
        "Other",
      ],
    },

    projectType: {
      type: String,
      trim: true,
    },

    requirementDescription: {
      type: String,
      trim: true,
    },
    requirementDescriptionI18n: {
      sourceLanguage: { type: String, enum: ["en", "zh-CN"] },
      en: { type: String, trim: true },
      zhCN: { type: String, trim: true },
    },

    // Lead Requirement Management
    requirements: {
      propertyName: { type: String, trim: true },
      siteLocation: { type: String, trim: true },
      numberOfFloors: { type: Number, min: 0 },
      projectScope: { type: String, enum: ["Full Interior", "Partial Interior"] },
      designRequired: Boolean,

      livingRoom: Boolean,
      masterBedroom: Boolean,
      otherBedrooms: { type: Number, min: 0 },
      diningArea: Boolean,
      bathroom: { type: Number, min: 0 },
      wardrobe: Boolean,
      walkInWardrobe: Boolean,
      tvUnit: Boolean,
      wallPanelling: Boolean,
      lighting: Boolean,
      painting: Boolean,
      poojaUnit: Boolean,
      balconyInterior: Boolean,
      furnitureWork: Boolean,

      receptionArea: Boolean,
      waitingArea: Boolean,
      cabins: { type: Number, min: 0 },
      conferenceRoom: Boolean,
      workstations: { type: Number, min: 0 },
      managerCabin: { type: Number, min: 0 },
      directorCabin: { type: Number, min: 0 },
      meetingRoom: { type: Number, min: 0 },
      pantry: Boolean,
      storageRoom: Boolean,
      washroom: { type: Number, min: 0 },
      glassPartition: Boolean,
      brandingAndSignage: Boolean,
      hvacWork: Boolean,
      fireSafetyWork: Boolean,
      commercialPropertyType: {
        type: String,
        enum: [
          "Office", "Retail Showroom", "Restaurant / Cafe", "Hotel", "Clinic / Hospital",
          "Salon / Spa", "Educational Institute", "Other",
        ],
      },

      // A selection can change independently of its previously recorded quantity.
      workSelections: {
        otherBedrooms: Boolean,
        bathroom: Boolean,
        cabins: Boolean,
        workstations: Boolean,
        managerCabin: Boolean,
        directorCabin: Boolean,
        meetingRoom: Boolean,
        washroom: Boolean,
      },

      kitchenCabinets: Boolean,
      bedAndHeadboard: Boolean,
      woodenDoors: Boolean,
      woodenPartitions: Boolean,
      woodenCeiling: Boolean,
      studyTable: Boolean,
      officeFurniture: Boolean,
      receptionCounter: Boolean,
      storageCabinets: Boolean,
      customFurniture: Boolean,

      customerRequirements: {
        type: String,
        trim: true,
      },

      interiorWorkRequirements: {
        type: String,
        trim: true,
      },

      numberOfRooms: {
        type: Number,
        min: 0,
      },

      areaSqFt: {
        type: Number,
        min: 0,
      },

      kitchenRequirement: {
        type: String,
        trim: true,
      },

      wardrobeRequirement: {
        type: String,
        trim: true,
      },

      livingRoomRequirement: {
        type: String,
        trim: true,
      },

      bedroomRequirement: {
        type: String,
        trim: true,
      },

      falseCeiling: {
        type: Boolean,
        default: false,
      },

      flooring: {
        type: Boolean,
        default: false,
      },

      electricalWork: {
        type: Boolean,
        default: false,
      },

      civilWork: {
        type: Boolean,
        default: false,
      },

      furnitureRequirement: {
        type: String,
        trim: true,
      },

      modularKitchen: {
        type: Boolean,
        default: false,
      },

      otherCustomizations: {
        type: String,
        trim: true,
      },

      customerBudget: {
        type: Number,
        min: 0,
      },

      expectedCompletionDate: {
        type: Date,
        min: new Date("1000-01-01"),
        max: new Date("9999-12-31T23:59:59.999Z"),
      },

      siteVisitRequired: {
        type: Boolean,
        default: false,
      },

      additionalNotes: {
        type: String,
        trim: true,
      },
    },

    estimatedProjectBudget: {
      type: Number,
      min: 0,
    },

    expectedStartDate: {
      type: Date,
    },

    leadSource: {
      type: String,
      trim: true,
    },

    leadPriority: {
      type: String,
      trim: true,
    },

    assignedSalesPerson: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    assignmentWorkspace: { type: mongoose.Schema.Types.ObjectId, default: null },

   leadStatus: {
  type: String,
  enum: [
    "Pending",
    "New",
    "Assigned",
    "Contacted",
    "Requirement Collected",
    "Site Visit Scheduled",
    "Site Visit Completed",
    "Estimation in Progress",
    "Quotation Prepared",
    "Under Verification",
    "Approved",
    "Negotiation",
    "Follow-up",
    "Won",
    "Lost",
    "Closed",
    "On Hold",
  ],
  default: "New",
  trim: true,
},

    remarks: {
      type: String,
      trim: true,
    },

    enquiryDate: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

const Lead = mongoose.model("Lead", leadSchema);

module.exports = Lead;
