const path = require("node:path");
const express = require("express");
const dotenv = require("dotenv");
const mongoose = require("mongoose");

dotenv.config({ path: path.join(__dirname, ".env"), quiet: true });
const privateConfig = dotenv.config({
  path: "/home/u217993607/domains/vcdcrm.famepixel.com/private-crm/.env",
  quiet: true,
});

const api = require("./src/app");
const app = express();
const configured = Boolean(process.env.JWT_SECRET && process.env.MONGO_URI);

app.get("/healthz", (_req, res) => {
  const ready = configured && mongoose.connection.readyState === 1;
  res.status(ready ? 200 : 503).json({ success: ready });
});
app.use(express.static(path.join(__dirname, "client")));
app.use("/api", (_req, res, next) => {
  if (configured && mongoose.connection.readyState === 1) return next();
  return res.set("Retry-After", "5").status(503).json({
    success: false,
    message: "The CRM database is temporarily unavailable. Please try again.",
  });
});
app.use(api);

async function connect() {
  if (!configured) {
    console.error("CRM runtime configuration is incomplete", privateConfig.error?.code || "");
    return;
  }
  try {
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    console.log("Interior CRM database connected");
  } catch (error) {
    console.error("Interior CRM database connection failed", error.name, error.code || "");
    setTimeout(connect, 5000);
  }
}

app.listen(process.env.PORT || 5001, () => {
  console.log("Interior CRM is listening");
  void connect();
});
