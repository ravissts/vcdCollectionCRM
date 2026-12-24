const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../src/models/User");
const Lead = require("../src/models/Lead");

test("lead verification, approval and rejection do not have action endpoints", async (t) => {
  const previous = process.env.JWT_SECRET; process.env.JWT_SECRET = "lead-workflow-audit-secret";
  t.after(() => { if (previous === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previous; });
  const actor = new mongoose.Types.ObjectId(), lead = new mongoose.Types.ObjectId();
  t.mock.method(User, "findOne", () => ({ select() { return this; }, lean: async () => ({ _id: actor, role: "Admin" }) }));
  t.mock.method(require("../src/services/legacyLeadWorkspace"), "ensureLegacyWorkspaces", (req, res, next) => next());
  const path = require.resolve("../src/routes/leadRoutes"); delete require.cache[path]; t.after(() => delete require.cache[path]);
  const app = express(); app.use("/leads", require(path));
  const server = await new Promise(resolve => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); }); t.after(() => new Promise(resolve => server.close(resolve)));
  const token = jwt.sign({ id: String(actor), role: "Admin" }, process.env.JWT_SECRET);
  for (const action of ["verify", "approve", "reject"]) for (const method of ["POST", "PATCH", "PUT"]) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/leads/${lead}/${action}`, { method, headers: { authorization: `Bearer ${token}` } });
    assert.equal(response.status, 404, `${method} ${action}`);
  }
  const statuses = Lead.schema.path("leadStatus").enumValues;
  assert.ok(statuses.includes("Under Verification")); assert.ok(statuses.includes("Approved")); assert.ok(!statuses.includes("Rejected"));
});
