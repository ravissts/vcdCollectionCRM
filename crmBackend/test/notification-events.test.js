const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Lead = require("../src/models/Lead");
const LeadActivity = require("../src/models/LeadActivity");
const User = require("../src/models/User");
const Role = require("../src/models/Role");
const Notification = require("../src/models/Notification");
const LeadWorkspaceArchive = require("../src/models/LeadWorkspaceArchive");
const events = require("../src/services/notificationEvents");
const leadController = require("../src/controllers/leadController");
const userController = require("../src/controllers/userController");
const response = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });
const chain = (value) => ({ select() { return this; }, sort() { return this; }, collation() { return this; }, session() { return this; }, lean: async () => value });

test("transactional event writer scopes recipients to active Admins and upserts stable keys", async (t) => {
  const session = {}; const admin = new mongoose.Types.ObjectId();
  t.mock.method(Notification, "createIndexes", async () => {});
  t.mock.method(User, "find", (filter) => { assert.deepEqual(filter, { role: "Admin", isActive: true }); return chain([{ _id: admin }]); });
  t.mock.method(Notification, "bulkWrite", async (ops, options) => { assert.equal(options.session, session); assert.equal(ops[0].updateOne.filter.eventKey, "lead-created:1"); assert.equal(ops[0].updateOne.filter.recipient, admin); assert.equal(ops[0].updateOne.upsert, true); });
  await events.notifyAdminsInTransaction([{ eventKey: "lead-created:1", title: "New Lead Created", message: "created", recordType: "lead", recordId: new mongoose.Types.ObjectId() }], session);
});

test("lead creation emits created and initial assignment events", async (t) => {
  const executiveEvents = [];
  t.mock.method(events, "notifySalesExecutiveInTransaction", async (items, recipient) => executiveEvents.push({ items, recipient }));
  const id = new mongoose.Types.ObjectId(); const assignee = new mongoose.Types.ObjectId(); const captured = [];
  t.mock.method(events, "ensureNotificationIndexes", async () => {});
  t.mock.method(Lead.db, "transaction", async (fn) => fn({}));
  t.mock.method(Lead, "exists", () => ({ session: async () => null }));
  t.mock.method(User, "findOne", filter => chain(filter.role ? { _id: assignee, role: "Sales Executive" } : { role: "Admin", _id: filter._id }));
  t.mock.method(Lead, "findOne", () => chain(null));
  t.mock.method(Lead, "create", async ([doc]) => [{ ...doc, _id: id }]);
  t.mock.method(LeadActivity, "create", async () => [{ _id: new mongoose.Types.ObjectId() }]);
  t.mock.method(events, "notifyAdminsInTransaction", async (value) => captured.push(...value));
  const res = response(); await leadController.createLead({ user: { role: "Admin", id }, body: { customerName: "Customer", mobileNumber: "9000000000", assignedSalesPerson: String(assignee), leadStatus: "Lost" } }, res);
  assert.equal(res.code, 201); assert.deepEqual(captured.map((item) => item.title), ["New Lead Created", "Lead Assigned"]); assert.equal(res.body.data.leadStatus, "New");
  assert.equal(captured[0].eventKey, `lead-created:${id}`);
  assert.equal(String(executiveEvents[0].recipient), String(assignee)); assert.equal(executiveEvents[0].items[0].eventKey, captured[1].eventKey);
});

test("updates emit assigned, reassigned and changed status only for actual changes", async (t) => {
  const executiveEvents = [];
  t.mock.method(events, "notifySalesExecutiveInTransaction", async (items, recipient) => executiveEvents.push({ items, recipient }));
  const id = new mongoose.Types.ObjectId(); const actor = new mongoose.Types.ObjectId(); const assignee = new mongoose.Types.ObjectId();
  let oldAssignee = null; let oldStatus = "New"; const captured = [];
  t.mock.method(events, "ensureNotificationIndexes", async () => {});
  t.mock.method(Lead.db, "transaction", async (fn) => fn({}));
  t.mock.method(LeadWorkspaceArchive, "create", async () => []);
  t.mock.method(User, "findOne", filter => chain(filter.role ? { _id: assignee, role: "Sales Executive" } : { role: "Admin", _id: filter._id }));
  t.mock.method(Lead, "findOne", () => ({ session: async () => ({ _id: id, customerName: "Customer", leadStatus: oldStatus, assignedSalesPerson: oldAssignee }) }));
  t.mock.method(Lead, "findOneAndUpdate", async (filter, update) => ({ _id: id, customerName: "Customer", leadNumber: "LD-1", leadStatus: update.$set.leadStatus ?? oldStatus, assignedSalesPerson: update.$set.assignedSalesPerson ?? oldAssignee, populate: async function () { return this; } }));
  t.mock.method(LeadActivity, "create", async () => [{ _id: new mongoose.Types.ObjectId() }]);
  t.mock.method(events, "notifyAdminsInTransaction", async (value) => captured.push(...value));
  let res = response(); await leadController.updateLead({ managementAccess: { updateStatus: true }, user: { role: "Admin", id: actor }, params: { id: String(id) }, body: { assignedSalesPerson: String(assignee), leadStatus: "Won" } }, res);
  assert.equal(res.code, 200); assert.equal(res.body.data.leadStatus, "Won"); assert.deepEqual(captured.map((item) => item.title), ["Lead Assigned", "Lead Status Changed"]);
  assert.equal(String(executiveEvents[0].recipient), String(assignee)); assert.equal(executiveEvents[0].items[0].title, "Lead Assigned");
  oldAssignee = new mongoose.Types.ObjectId(); captured.length = 0;
  res = response(); await leadController.updateLead({ managementAccess: { updateStatus: true }, user: { role: "Admin", id: actor }, params: { id: String(id) }, body: { assignedSalesPerson: String(assignee) } }, res);
  assert.equal(res.code, 200); assert.deepEqual(captured.map(item => item.title), ["Lead Reassigned"]); assert.equal(executiveEvents[1].items[0].title, "Lead Reassigned");
  oldAssignee = assignee; captured.length = 0;
  res = response(); await leadController.updateLead({ managementAccess: { updateStatus: true }, user: { role: "Admin", id: actor }, params: { id: String(id) }, body: { assignedSalesPerson: String(assignee), leadStatus: "New" } }, res);
  assert.equal(res.code, 200); assert.equal(captured.length, 0); assert.equal(executiveEvents.length, 2);
  res = response(); await leadController.updateLead({ managementAccess: { updateStatus: true }, user: { role: "Admin", id: actor }, params: { id: String(id) }, body: { assignedSalesPerson: String(assignee), leadStatus: "Won" } }, res);
  assert.equal(res.code, 200); assert.equal(res.body.data.leadStatus, "Won"); assert.deepEqual(captured.map((item) => item.title), ["Lead Status Changed"]);
});

test("user creation emits an event inside the user transaction", async (t) => {
  const id = new mongoose.Types.ObjectId(); const captured = [];
  t.mock.method(User.db, "transaction", async (fn) => fn({}));
  t.mock.method(User, "findOne", async () => null);
  t.mock.method(Role, "findOneAndUpdate", () => chain({ _id: id, name: "Sales Executive" }));
  t.mock.method(User, "create", async ([doc]) => [{ ...doc, _id: id }]);
  t.mock.method(User, "findById", () => ({ select: async () => ({ _id: id }) }));
  t.mock.method(events, "notifyAdminsInTransaction", async (value) => captured.push(...value));
  const res = response(); await userController.createUser({ user: { id }, body: { name: "Employee", email: "a@example.com", password: "password", role: "Sales Executive" } }, res);
  assert.equal(res.code, 201); assert.equal(captured[0].title, "New User Created"); assert.equal(captured[0].eventKey, `user-created:${id}`);
});

test("bulk assignment emits one event per changed lead with distinct activity keys", async (t) => {
  const executiveEvents = [];
  t.mock.method(events, "notifySalesExecutiveInTransaction", async (items, recipient) => executiveEvents.push({ items, recipient }));
  const first = new mongoose.Types.ObjectId(); const second = new mongoose.Types.ObjectId(); const assignee = new mongoose.Types.ObjectId(); const old = new mongoose.Types.ObjectId(); const actor = new mongoose.Types.ObjectId();
  const ids = [first, second]; const captured = [];
  t.mock.method(events, "ensureNotificationIndexes", async () => {});
  t.mock.method(Lead.db, "transaction", async (fn) => fn({}));
  t.mock.method(LeadWorkspaceArchive, "create", async () => []);
  t.mock.method(Lead, "updateOne", async () => ({ matchedCount: 1 }));
  t.mock.method(User, "findOne", filter => chain(filter.role ? { _id: assignee, role: "Sales Executive", name: "Assignee" } : { role: "Admin", _id: filter._id }));
  t.mock.method(Lead, "find", () => chain([{ _id: first, customerName: "One", assignedSalesPerson: null }, { _id: second, customerName: "Two", assignedSalesPerson: old }]));
  t.mock.method(Lead, "updateMany", async () => ({ matchedCount: 2 }));
  t.mock.method(LeadActivity, "insertMany", async (records) => records.map((record) => ({ ...record, _id: new mongoose.Types.ObjectId() })));
  t.mock.method(events, "notifyAdminsInTransaction", async (value) => captured.push(...value));
  const res = response(); await leadController.bulkAssignLeads({ leadVisibility: { all: true }, user: { role: "Admin", id: actor }, body: { leadIds: ids.map(String), assigneeId: String(assignee) } }, res);
  assert.equal(res.code, 200); assert.deepEqual(captured.map((item) => item.title), ["Lead Assigned", "Lead Reassigned"]);
  assert.notEqual(captured[0].eventKey, captured[1].eventKey);
  assert.equal(String(executiveEvents[0].recipient), String(assignee)); assert.deepEqual(executiveEvents[0].items.map((item) => item.title), ["Lead Assigned", "Lead Reassigned"]);
});

test("imported leads emit creation notifications within their save transaction", async (t) => {
  const workbook = require("../src/services/leadImportWorkbook");
  const ImportHistory = require("../src/models/LeadImportHistory");
  const lead = { _id: new mongoose.Types.ObjectId(), customerName: "Imported", mobileNumber: "9000000000", save: async () => {} };
  const captured = []; const executiveEvents = [];
  const assigned = new mongoose.Types.ObjectId();
  const second = { _id: new mongoose.Types.ObjectId(), customerName: "Assigned", mobileNumber: "9000000001", assignedSalesPerson: assigned, save: async () => {} };
  t.mock.method(workbook, "readWorkbook", async () => [{ row: 2, lead, messages: [] }, { row: 3, lead: second, messages: [] }]);
  t.mock.method(Lead, "find", () => ({ select() { return this; }, lean() { return this; }, async *cursor() {} }));
  t.mock.method(Lead, "countDocuments", async () => 0);
  t.mock.method(events, "ensureNotificationIndexes", async () => {});
  t.mock.method(Lead.db, "transaction", async (fn) => fn({}));
  t.mock.method(ImportHistory, "create", async () => ({ id: "import", createdAt: new Date() }));
  t.mock.method(events, "notifyAdminsInTransaction", async (items) => captured.push(...items));
  t.mock.method(events, "notifySalesExecutiveInTransaction", async (items, recipient) => executiveEvents.push({ items, recipient }));
  t.mock.method(LeadActivity, "create", async () => [{ _id: new mongoose.Types.ObjectId() }]);
  const { importLeads } = require("../src/controllers/leadImportController");
  const res = response(); await importLeads({ user: { id: new mongoose.Types.ObjectId() }, file: { buffer: Buffer.from("test"), originalname: "leads.xlsx" } }, res);
  assert.equal(res.code, 200); assert.equal(res.body.data.imported, 2); assert.equal(lead.leadStatus, "New"); assert.equal(captured[0].eventKey, `lead-created:${lead._id}`); assert.equal(second.leadStatus, "New"); assert.equal(String(executiveEvents[0].recipient), String(assigned)); assert.equal(executiveEvents[0].items[0].title, "Lead Assigned");
});


test("unassigned new leads always start New despite submitted status", async (t) => {
  const id = new mongoose.Types.ObjectId();
  t.mock.method(events, "ensureNotificationIndexes", async () => {});
  t.mock.method(Lead.db, "transaction", async (fn) => fn({}));
  t.mock.method(Lead, "exists", () => ({ session: async () => null }));
  t.mock.method(Lead, "findOne", () => chain(null));
  t.mock.method(Lead, "create", async ([doc]) => [{ ...doc, _id: id }]);
  t.mock.method(LeadActivity, "create", async () => [{ _id: new mongoose.Types.ObjectId() }]);
  t.mock.method(events, "notifyAdminsInTransaction", async () => {});
  const res = response(); await leadController.createLead({ user: { role: "Admin", id }, body: { customerName: "Customer", mobileNumber: "9000000000", leadStatus: "Won" } }, res);
  assert.equal(res.code, 201); assert.equal(res.body.data.leadStatus, "New");
});

test("bulk assignment preserves all statuses and emits only assignment events", async (t) => {
  const executiveEvents = [];
  t.mock.method(events, "notifySalesExecutiveInTransaction", async (items, recipient) => executiveEvents.push({ items, recipient }));
  const first = new mongoose.Types.ObjectId(); const unchanged = new mongoose.Types.ObjectId(); const assignee = new mongoose.Types.ObjectId(); const actor = new mongoose.Types.ObjectId();
  const updates = []; const captured = [];
  t.mock.method(events, "ensureNotificationIndexes", async () => {});
  t.mock.method(Lead.db, "transaction", async (fn) => fn({}));
  t.mock.method(LeadWorkspaceArchive, "create", async () => []);
  t.mock.method(Lead, "updateOne", async () => ({ matchedCount: 1 }));
  t.mock.method(User, "findOne", filter => chain(filter.role ? { _id: assignee, role: "Sales Executive", name: "Assignee" } : { role: "Admin", _id: filter._id }));
  t.mock.method(Lead, "find", () => chain([{ _id: first, customerName: "One", leadStatus: "Won", assignedSalesPerson: null }, { _id: unchanged, customerName: "Two", leadStatus: "Lost", assignedSalesPerson: assignee }]));
  t.mock.method(Lead, "updateMany", async (filter, update) => { updates.push({ filter, update }); return { matchedCount: filter._id.$in.length }; });
  t.mock.method(LeadActivity, "insertMany", async (records) => records.map((record) => ({ ...record, _id: new mongoose.Types.ObjectId() })));
  t.mock.method(events, "notifyAdminsInTransaction", async (items) => captured.push(...items));
  const res = response(); await leadController.bulkAssignLeads({ leadVisibility: { all: true }, user: { role: "Admin", id: actor }, body: { leadIds: [String(first), String(unchanged)], assigneeId: String(assignee) } }, res);
  assert.equal(res.code, 200); assert.equal(updates.length, 1);
  assert.equal(Object.hasOwn(updates[0].update.$set, "leadStatus"), false);
  assert.deepEqual(captured.map((item) => item.title), ["Lead Assigned"]);
});

test("Sales Executive can select Follow-up without changing final-status or Team Leader rules", async (t) => {
  const id = new mongoose.Types.ObjectId(); const actor = new mongoose.Types.ObjectId(); let previousStatus = "New";
  t.mock.method(events, "ensureNotificationIndexes", async () => {});
  t.mock.method(Lead.db, "transaction", async (fn) => fn({}));
  t.mock.method(Lead, "findOne", () => ({ session: async () => ({ _id: id, customerName: "Customer", leadStatus: previousStatus, assignedSalesPerson: actor }) }));
  t.mock.method(Lead, "findOneAndUpdate", async (filter, update) => ({ _id: id, customerName: "Customer", assignedSalesPerson: actor, leadStatus: update.$set.leadStatus, populate: async function () { return this; } }));
  t.mock.method(LeadActivity, "create", async () => [{ _id: new mongoose.Types.ObjectId() }]);
  t.mock.method(events, "notifyAdminsInTransaction", async () => {});
  let res = response(); await leadController.updateLead({ managementAccess: { updateStatus: true }, user: { role: "Sales Executive", id: actor }, params: { id: String(id) }, body: { leadStatus: "Follow-up" } }, res);
  assert.equal(res.code, 200); assert.equal(res.body.data.leadStatus, "Follow-up");
  previousStatus = "Won"; res = response(); await leadController.updateLead({ managementAccess: { updateStatus: true }, user: { role: "Sales Executive", id: actor }, params: { id: String(id) }, body: { leadStatus: "Follow-up" } }, res); assert.equal(res.code, 403);
  previousStatus = "New"; res = response(); await leadController.updateLead({ managementAccess: { updateStatus: true }, user: { role: "Team Leader", id: actor }, params: { id: String(id) }, body: { leadStatus: "Follow-up" } }, res); assert.equal(res.code, 400);
});


test("Sales Executive event writer filters by role and active status and uses recipient-scoped upserts", async (t) => {
  const recipient = new mongoose.Types.ObjectId(); const session = {}; const calls = [];
  let eligible = true;
  t.mock.method(User, "findOne", (filter) => {
    assert.equal(String(filter._id), String(recipient)); assert.equal(filter.role, "Sales Executive"); assert.equal(filter.isActive, true);
    return chain(eligible ? { _id: recipient } : null);
  });
  t.mock.method(Notification, "bulkWrite", async (ops, options) => { calls.push({ ops, options }); });
  const event = { eventKey: "lead-assignment:activity", title: "Lead Assigned", message: "Assigned", recordType: "lead", recordId: new mongoose.Types.ObjectId() };
  await events.notifySalesExecutiveInTransaction([event], recipient, session);
  await events.notifySalesExecutiveInTransaction([event], recipient, session);
  assert.equal(calls.length, 2); assert.equal(calls[0].options.session, session);
  assert.equal(calls[0].ops[0].updateOne.filter.recipient, recipient); assert.equal(calls[0].ops[0].updateOne.filter.eventKey, event.eventKey); assert.equal(calls[0].ops[0].updateOne.upsert, true);
  eligible = false; await events.notifySalesExecutiveInTransaction([event], recipient, session);
  await events.notifySalesExecutiveInTransaction([event], null, session);
  assert.equal(calls.length, 2);
});
