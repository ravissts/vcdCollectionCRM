require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("./config/db");
const Role = require("./models/Role");
const User = require("./models/User");

async function migrateUserRoles() {
  try {
    await connectDB();

    const roles = await Role.find().select("_id name").lean();
    let updated = 0;
    for (const { _id, name } of roles) {
      const result = await User.updateMany(
        { role: name, roleId: { $ne: _id } },
        { $set: { roleId: _id } },
        { timestamps: false }
      );
      updated += result.modifiedCount;
    }

    const unmatched = await User.aggregate([
      { $match: { role: { $nin: roles.map(({ name }) => name) } } },
      { $group: { _id: "$role", count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]);
    const unmatchedCount = unmatched.reduce((total, { count }) => total + count, 0);

    console.log(`User role migration complete. Updated ${updated}; unmatched ${unmatchedCount}.`);
    for (const { _id, count } of unmatched) {
      console.log(`  ${_id == null ? "(missing role)" : JSON.stringify(_id)}: ${count}`);
    }
  } catch (error) {
    console.error("User Role Migration Error:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

migrateUserRoles();
