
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

    // Lead Requirement Management
    requirements: {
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

    leadStatus: {
      type: String,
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
