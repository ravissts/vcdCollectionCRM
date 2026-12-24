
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
const authMiddleware = require("./middleware/authMiddleware");
const { loadViewPermissions, requireViewPermission } = require("./middleware/viewPermissions");
const { getSalespersonReportDetail } = require("./controllers/salespersonReportController");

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

app.get("/api/view-permissions", authMiddleware, loadViewPermissions, (req, res) => res.json({ success: true, data: req.viewPermissions }));

// These read-only aliases reuse the existing data scopes without exposing write routes.
function viewReads(paths) {
  return (req, res, next) => req.method === "GET" && paths.some((path) => path.test(req.path)) ? next() : res.sendStatus(404);
}
const rootRead = [/^\/?$/];
const dashboardAccess = [authMiddleware, loadViewPermissions, requireViewPermission("dashboard")];
const reportAccess = [authMiddleware, loadViewPermissions, requireViewPermission("reports")];
app.get("/api/reports/salespeople/:id", ...reportAccess, getSalespersonReportDetail);
app.use("/api/dashboard/leads", ...dashboardAccess, viewReads([...rootRead, /^\/team\/?$/, /^\/team\/[a-f\d]{24}\/?$/i]), leadRoutes);
app.use("/api/dashboard/users", ...dashboardAccess, viewReads(rootRead), userRoutes);
app.use("/api/dashboard/quotations", ...dashboardAccess, viewReads(rootRead), quotationRoutes);
app.use("/api/reports/leads", ...reportAccess, viewReads(rootRead), leadRoutes);
app.use("/api/reports/users", ...reportAccess, viewReads(rootRead), userRoutes);
module.exports = app;
