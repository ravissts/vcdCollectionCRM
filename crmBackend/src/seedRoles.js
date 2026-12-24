require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("./config/db");
const Role = require("./models/Role");

const teamLeaderPermissions = [
  "dashboard:view",
  "leads:viewTeam",
  "leads:verify",
  "leads:approve",
  "leads:reject",
  "leads:assign",
  "leads:reassign",
  "quotations:reviewEstimates",
  "salesTeam:monitorPerformance",
];

const salesExecutivePermissions = [
  "dashboard:view",
  "leads:viewAssigned",
  "leads:updateRequirements",
  "leads:updateStatus",
  "leads:addNotes",
  "quotations:addEstimates",
  "followUps:create",
  "siteVisits:schedule",
];

const defaultRoles = [
  {
    name: "Admin",
    description: "Full access to CRM modules and administration.",
    permissions: [
      ...teamLeaderPermissions,
      ...salesExecutivePermissions,
      "dashboard:view",
      "users:manage",
      "leads:viewAll",
      "leads:create",
      "leads:update",
      "leads:delete",
      "leads:import",
      "leads:bulkAssign",
      "leads:viewActivity",
      "followUps:view",
      "followUps:update",
      "followUps:delete",
      "reports:view",
      "settings:manage",
    ],
  },
  {
    name: "Team Leader",
    description: "Oversees team leads, quotation reviews, and sales performance.",
    permissions: teamLeaderPermissions,
  },
  {
    name: "Sales Executive",
    description: "Manages assigned leads and customer follow-ups.",
    permissions: salesExecutivePermissions,
  },
];

async function seedRoles() {
  try {
    await connectDB();
    await Role.createIndexes();

    let inserted = 0;
    for (const { name, description, permissions } of defaultRoles) {
      const now = new Date();
      const result = await Role.updateOne(
        { name },
        {
          $setOnInsert: {
            description,
            permissions: Object.fromEntries(permissions.map((permission) => [permission, true])),
            isSystem: true,
            isActive: true,
            createdAt: now,
            updatedAt: now,
          },
        },
        { upsert: true, runValidators: true, timestamps: false }
      );
      inserted += result.upsertedCount;
    }

    console.log(`Default roles ready. Inserted ${inserted}, kept ${defaultRoles.length - inserted} existing.`);
  } catch (error) {
    console.error("Role Seed Error:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seedRoles();
