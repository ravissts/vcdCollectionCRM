
const express = require("express");
const cors = require("cors");

const app = express();

// Routes
const authRoutes = require("./routes/authRoutes");
const leadRoutes = require("./routes/leadRoutes");
const leadImportRoutes = require("./routes/leadImportRoutes");
const userRoutes = require("./routes/userRoutes");
const followUpRoutes = require("./routes/followUpRoutes");
const roleRoutes = require("./routes/roleRoutes");
const materialRoutes = require("./routes/materialRoutes");
const quotationRoutes = require("./routes/quotationRoutes");
const materialCategoryRoutes = require("./routes/materialCategoryRoutes");
const notificationRoutes = require("./routes/notificationRoutes");

// Middleware
app.use(cors());
app.use(express.json());

// Health Check
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Interior CRM API is running",
  });
});

// Authentication Routes
app.use("/api/auth", authRoutes);
app.use("/api/leads/import", leadImportRoutes);
app.use("/api/leads", leadRoutes);
app.use("/api/users", userRoutes);
app.use("/api/follow-ups", followUpRoutes);
app.use("/api/roles", roleRoutes);
app.use("/api/materials", materialRoutes);
app.use("/api/quotations", quotationRoutes);
app.use("/api/material-categories", materialCategoryRoutes);
app.use("/api/notifications", notificationRoutes);
module.exports = app;
