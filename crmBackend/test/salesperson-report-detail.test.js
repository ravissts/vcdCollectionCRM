const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const User = require("../src/models/User");
const Lead = require("../src/models/Lead");
const LeadActivity = require("../src/models/LeadActivity");
const { getSalespersonReportDetail } = require("../src/controllers/salespersonReportController");

const original = [User.findOne, Lead.find, LeadActivity.find];
after(() => { [User.findOne, Lead.find, LeadActivity.find] = original; });
const response = () => ({ statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } });
const query = (value) => ({ select() { return this; }, sort() { return this; }, lean: async () => value });

test("report detail restricts access and queries only the selected member's leads", async () => {
  const id = new mongoose.Types.ObjectId();
  let res = response();
  await getSalespersonReportDetail({ user: { role: "Team Leader" }, params: { id: String(id) } }, res);
  assert.equal(res.statusCode, 403);
  res = response();
  await getSalespersonReportDetail({ user: { role: "Admin" }, params: { id: "invalid" } }, res);
  assert.equal(res.statusCode, 400);
  const leadId = new mongoose.Types.ObjectId();
  User.findOne = (filter) => { assert.equal(String(filter._id), String(id)); return query({ _id: id, name: "Asha" }); };
  Lead.find = (filter) => { assert.equal(String(filter.$expr.$eq[1]), String(id)); return query([{ _id: leadId, leadStatus: "Won" }]); };
  const assignmentDate = new Date("2026-01-01T00:00:00Z");
  LeadActivity.find = (filter) => { assert.deepEqual(filter.leadId.$in, [leadId]); assert.equal(filter.changes.$elemMatch.newValue, String(id)); return query([{ leadId, createdAt: assignmentDate }, { leadId, createdAt: new Date("2025-01-01") }]); };
  res = response();
  await getSalespersonReportDetail({ user: { role: "Admin" }, params: { id: String(id) } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.member.name, "Asha");
  assert.equal(res.body.data.leads[0].assignmentDate, assignmentDate);
});
