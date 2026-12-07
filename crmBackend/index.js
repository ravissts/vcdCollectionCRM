const path = require("node:path");
const express = require("express");
const dotenv = require("dotenv");

dotenv.config({ path: path.join(__dirname, ".env"), quiet: true });
dotenv.config({
  path: path.join(process.env.HOME || __dirname, "domains", "vcdcrm.famepixel.com", "private-crm", ".env"),
  quiet: true,
});

const api = require("./src/app");
const connectDB = require("./src/config/db");
const app = express();

app.get("/healthz", (_req, res) => res.json({ success: true }));
app.use(express.static(path.join(__dirname, "client")));
app.use(api);

async function start() {
  if (!process.env.JWT_SECRET) {
    console.error("JWT_SECRET is required");
    process.exitCode = 1;
    return;
  }
  await connectDB();
  app.listen(process.env.PORT || 5001, () => console.log("Interior CRM is ready"));
}

start();
