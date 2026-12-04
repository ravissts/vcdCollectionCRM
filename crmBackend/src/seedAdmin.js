require("dotenv").config();

const connectDB = require("./config/db");
const User = require("./models/User");

const seedAdmin = async () => {
  try {
    await connectDB();

    const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD;
    const adminName = process.env.ADMIN_NAME || "Admin";

    if (!adminEmail || !adminPassword) {
      throw new Error(
        "ADMIN_EMAIL and ADMIN_PASSWORD are required in .env"
      );
    }

    if (adminPassword.length < 8) {
      throw new Error("Admin password must be at least 8 characters");
    }

    const existingAdmin = await User.findOne({ email: adminEmail });

    if (existingAdmin) {
      console.log("Admin account already exists. No changes made.");
      process.exit(0);
    }

    await User.create({
      name: adminName,
      email: adminEmail,
      password: adminPassword,
      role: "Admin",
      isActive: true,
    });

    console.log("Initial Admin account created successfully.");
    process.exit(0);
  } catch (error) {
    console.error("Admin Seed Error:", error.message);
    process.exit(1);
  }
};

seedAdmin();