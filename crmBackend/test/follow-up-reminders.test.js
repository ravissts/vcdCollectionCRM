const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Notification = require("../src/models/Notification");
const User = require("../src/models/User");
const FollowUp = require("../src/models/FollowUp");
const { notifyAdmins } = require("../src/services/notificationEvents");
const { endOfDueDate, generateFollowUpReminders } = require("../src/services/followUpReminderWorker");

test("reminder due-date boundary uses the configured business day", () => {
  assert.equal(endOfDueDate(new Date("2027-03-01T18:29:00Z"), "Asia/Kolkata").toISOString(), "2027-03-02T00:00:00.000Z");
  assert.equal(endOfDueDate(new Date("2027-03-01T18:30:00Z"), "Asia/Kolkata").toISOString(), "2027-03-03T00:00:00.000Z");
});

test("due reminders reach active Admins and only the assigned active Sales Executive without duplicates", async (t) => {
  const admin = new mongoose.Types.ObjectId(); const sales = new mongoose.Types.ObjectId();
  const other = new mongoose.Types.ObjectId(); const first = new mongoose.Types.ObjectId(); const second = new mongoose.Types.ObjectId();
  const workspace = new mongoose.Types.ObjectId();
  const stored = new Map(); const queries = [];
  t.mock.method(Notification, "createIndexes", async () => {});
  t.mock.method(User, "find", (filter) => {
    queries.push(filter);
    const matched = [{ _id: admin }];
    if (filter.$or.some((entry) => String(entry._id || "") === String(sales) && entry.role === "Sales Executive")) matched.push({ _id: sales });
    return { select() { return this; }, lean: async () => matched };
  });
  t.mock.method(Notification, "bulkWrite", async (ops) => {
    for (const { updateOne } of ops) {
      const recipient = String(updateOne.filter.recipient);
      if (!updateOne.filter.eventKey.$in.some((key) => stored.has(`${recipient}:${key}`))) {
        const item = updateOne.update.$setOnInsert;
        stored.set(`${recipient}:${item.eventKey}`, item);
      }
    }
  });
  t.mock.method(FollowUp, "find", (filter) => {
    assert.deepEqual(filter, { status: "Pending", followUpDate: { $lt: new Date("2027-03-02T00:00:00.000Z") } });
    return { select() { return this; }, populate(path, fields) { assert.match(fields, /assignedSalesPerson/); return this; }, lean() { return this; }, async *cursor() {
      yield { _id: first, createdBy: admin, assignmentWorkspace: workspace, leadId: { leadNumber: "LD-1", assignedSalesPerson: sales, assignmentWorkspace: workspace } };
      yield { _id: second, createdBy: other, assignmentWorkspace: workspace, leadId: { leadNumber: "LD-2", assignedSalesPerson: other, assignmentWorkspace: workspace } };
    } };
  });
  await generateFollowUpReminders(new Date("2027-03-01T12:00:00Z"));
  await generateFollowUpReminders(new Date("2027-03-01T12:01:00Z"));
  assert.equal(stored.size, 3);
  assert.ok(stored.has(`${admin}:follow-up-reminder:${first}:recipient:${admin}`));
  assert.ok(stored.has(`${sales}:follow-up-reminder:${first}:recipient:${sales}`));
  assert.ok(stored.has(`${admin}:follow-up-reminder:${second}:recipient:${admin}`));
  assert.ok(queries.every((filter) => filter.isActive === true && filter.$or[0].role === "Admin"));
});

test("a legacy Admin reminder is not duplicated when recipient-specific keys are introduced", async (t) => {
  const admin = new mongoose.Types.ObjectId(); const followUp = new mongoose.Types.ObjectId();
  const legacy = `follow-up-reminder:${followUp}`;
  const stored = new Map([[`${admin}:${legacy}`, { eventKey: legacy, readAt: new Date(), deletedAt: new Date() }]]);
  t.mock.method(User, "find", () => ({ select() { return this; }, lean: async () => [{ _id: admin }] }));
  t.mock.method(Notification, "bulkWrite", async (ops) => {
    const item = ops[0].updateOne;
    if (!item.filter.eventKey.$in.some((key) => stored.has(`${admin}:${key}`))) stored.set(`${admin}:${item.update.$setOnInsert.eventKey}`, item.update.$setOnInsert);
  });
  const { notifyFollowUpRecipients } = require("../src/services/notificationEvents");
  await notifyFollowUpRecipients({ eventKey: legacy, title: "Follow-up Reminder", message: "Due", recordType: "followUp", recordId: followUp }, null);
  assert.equal(stored.size, 1);
});

test("empty admin list creates no notifications", async (t) => {
  t.mock.method(Notification, "init", async () => {});
  t.mock.method(User, "find", () => ({ select() { return this; }, lean: async () => [] }));
  t.mock.method(Notification, "bulkWrite", () => { throw new Error("unexpected write"); });
  await notifyAdmins({ eventKey: "test" });
});

test("an old workspace reminder is sent to Admin but not the current assignee", async (t) => {
  const admin = new mongoose.Types.ObjectId(); const sales = new mongoose.Types.ObjectId();
  const followUp = new mongoose.Types.ObjectId(); let recipients;
  t.mock.method(User, "find", (filter) => {
    recipients = filter.$or;
    return { select() { return this; }, lean: async () => [{ _id: admin }] };
  });
  t.mock.method(Notification, "bulkWrite", async () => {});
  t.mock.method(FollowUp, "find", () => ({ select() { return this; }, populate() { return this; }, lean() { return this; }, async *cursor() {
    yield { _id: followUp, assignmentWorkspace: new mongoose.Types.ObjectId(), leadId: { customerName: "Customer", assignedSalesPerson: sales, assignmentWorkspace: new mongoose.Types.ObjectId() } };
  } }));
  await generateFollowUpReminders(new Date("2027-03-01T12:00:00Z"));
  assert.deepEqual(recipients, [{ role: "Admin" }]);
});

test("a legacy reminder with no workspace goes only to Admin", async (t) => {
  const admin = new mongoose.Types.ObjectId(); const sales = new mongoose.Types.ObjectId();
  let recipients;
  t.mock.method(User, "find", (filter) => { recipients = filter.$or; return { select() { return this; }, lean: async () => [{ _id: admin }] }; });
  t.mock.method(Notification, "bulkWrite", async () => {});
  t.mock.method(FollowUp, "find", () => ({ select() { return this; }, populate() { return this; }, lean() { return this; }, async *cursor() {
    yield { _id: new mongoose.Types.ObjectId(), leadId: { customerName: "Customer", assignedSalesPerson: sales } };
  } }));
  await generateFollowUpReminders(new Date("2027-03-01T12:00:00Z"));
  assert.deepEqual(recipients, [{ role: "Admin" }]);
});
