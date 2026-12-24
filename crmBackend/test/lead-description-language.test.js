const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Lead = require("../src/models/Lead");
const Role = require("../src/models/Role");
const LeadActivity = require("../src/models/LeadActivity");
const LeadWorkspaceArchive = require("../src/models/LeadWorkspaceArchive");
const User = require("../src/models/User");
const events = require("../src/services/notificationEvents");
const controller = require("../src/controllers/leadController");
const { ensureLegacyWorkspaces } = require("../src/services/legacyLeadWorkspace");
const { selectedDescription } = require("../src/services/leadDescriptionLanguage");

const response = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });

test("selected description uses explicit translations and falls back to original legacy text", () => {
  const chinese = { requirementDescription: "原始需求", requirementDescriptionI18n: { sourceLanguage: "zh-CN", en: "English version", zhCN: "中文版本" } };
  assert.equal(selectedDescription(chinese, "en"), "English version");
  assert.equal(selectedDescription(chinese, "zh-CN,zh;q=0.9"), "中文版本");
  const english = { requirementDescription: "Original English", requirementDescriptionI18n: { sourceLanguage: "en", zhCN: "中文翻译" } };
  assert.equal(selectedDescription(english, "zh-CN"), "中文翻译");
  assert.equal(selectedDescription(english, "en"), "Original English");
  assert.equal(selectedDescription({ requirementDescription: "旧记录" }, "en"), "旧记录");
});

test("list and detail preserve original fields, return selected display, and respect assignment filters", async (t) => {
  const id = new mongoose.Types.ObjectId(); const owner = new mongoose.Types.ObjectId(); const other = new mongoose.Types.ObjectId();
  const lead = new Lead({ _id: id, customerName: "Test", mobileNumber: "9000000001", assignedSalesPerson: owner, requirementDescription: "原文", requirementDescriptionI18n: { sourceLanguage: "zh-CN", en: "English" } });
  const permitted = filter => !filter.$expr || filter.$expr.$in[1].some(id => String(id) === String(owner));
  t.mock.method(Lead, "find", filter => ({ populate() { return this; }, sort: async () => permitted(filter) ? [lead] : [] }));
  t.mock.method(Lead, "findOne", filter => ({ populate: async () => permitted(filter) ? lead : null }));
  for (const [role, actor, expected] of [["Admin", other, 200], ["Sales Executive", owner, 200], ["Sales Executive", other, 404]]) {
    const req = { user: { role, id: actor }, leadVisibility: role === "Admin" ? { all: true } : { assigneeIds: [actor] }, params: { id: String(id) }, headers: { "accept-language": "en" } };
    const detail = response(); await controller.getSingleLead(req, detail); assert.equal(detail.code, expected);
    if (expected === 200) { assert.equal(detail.body.data.requirementDescription, "原文"); assert.equal(detail.body.data.requirementDescriptionDisplay, "English"); }
    const list = response(); await controller.getAllLeads(req, list); assert.equal(list.body.data.length, expected === 200 ? 1 : 0);
  }
});

test("only Admin can update translations, partial updates retain original and other language", async (t) => {
  const id = new mongoose.Types.ObjectId(); const owner = new mongoose.Types.ObjectId();
  let lead = new Lead({ _id: id, customerName: "Test", mobileNumber: "9000000001", assignedSalesPerson: owner, requirementDescription: "原始文本", requirementDescriptionI18n: { sourceLanguage: "zh-CN", zhCN: "中文" } });
  lead.populate = async function () { return this; };
  t.mock.method(events, "ensureNotificationIndexes", async () => {});
  t.mock.method(Lead.db, "transaction", async fn => fn({}));
  t.mock.method(Lead, "findOne", filter => ({ session: async () => !filter.assignedSalesPerson || String(filter.assignedSalesPerson) === String(owner) ? lead : null }));
  t.mock.method(Lead, "findOneAndUpdate", async (filter, update) => { lead.set(update.$set); return lead; });
  t.mock.method(LeadActivity, "create", async () => { throw new Error("translation-only update should not change activity history"); });
  async function update(role, actor, body) { const res = response(); await controller.updateLead({ user: { role, id: actor }, params: { id: String(id) }, headers: { "accept-language": "en" }, managementAccess: role === "Admin" ? { update: true, updateRequirements: true, updateStatus: true, addNotes: true } : {}, body }, res); return res; }
  const saved = await update("Admin", owner, { requirementDescriptionI18n: { en: "English" } });
  assert.equal(saved.code, 200); assert.equal(saved.body.data.requirementDescription, "原始文本");
  assert.equal(saved.body.data.requirementDescriptionI18n.zhCN, "中文"); assert.equal(saved.body.data.requirementDescriptionDisplay, "English");
  const displayOnly = await update("Admin", owner, { requirementDescriptionDisplay: "Not persisted" });
  assert.equal(displayOnly.code, 200); assert.equal(displayOnly.body.data.requirementDescription, "原始文本");
  assert.equal((await update("Sales Executive", owner, { requirementDescriptionI18n: { en: "No" } })).code, 403);
  assert.equal((await update("Team Leader", owner, { requirementDescriptionI18n: { en: "No" } })).code, 403);
  assert.equal((await update("Sales Executive", new mongoose.Types.ObjectId(), { requirementDescriptionI18n: { en: "No" } })).code, 404);
  assert.equal((await update("Admin", owner, { requirementDescriptionI18n: { sourceLanguage: "ja" } })).code, 400);
});

test("create accepts explicit versions without replacing original text", async (t) => {
  t.mock.method(Role, "findOne", () => ({ lean: async () => ({ permissions: { "leads:create": true } }) }));
  let created;
  t.mock.method(events, "ensureNotificationIndexes", async () => {});
  t.mock.method(events, "notifyAdminsInTransaction", async () => {});
  t.mock.method(Lead.db, "transaction", async fn => fn({}));
  t.mock.method(Lead, "exists", () => ({ session: async () => false }));
  t.mock.method(Lead, "findOne", () => ({ select() { return this; }, sort() { return this; }, collation() { return this; }, session() { return this; }, lean: async () => null }));
  t.mock.method(Lead, "create", async ([data]) => { created = new Lead(data); return [created]; });
  t.mock.method(LeadActivity, "create", async () => [{ _id: new mongoose.Types.ObjectId() }]);
  const res = response();
  await controller.createLead({ user: { role: "Admin", id: new mongoose.Types.ObjectId() }, headers: { "accept-language": "zh-CN" }, body: { customerName: "Test", mobileNumber: "9000000001", requirementDescription: "Original", requirementDescriptionI18n: { sourceLanguage: "en", en: "Original", zhCN: "中文" } } }, res);
  assert.equal(res.code, 201); assert.equal(created.requirementDescription, "Original");
  assert.equal(res.body.data.requirementDescriptionDisplay, "中文");
  const invalid = response(); await controller.createLead({ user: { role: "Admin" }, body: { customerName: "Test", mobileNumber: "9000000001", requirementDescriptionI18n: { zhCN: 123 } } }, invalid);
  assert.equal(invalid.code, 400);
});

test("single and bulk reassignment archive translations and clear the new workspace", async (t) => {
  const id = new mongoose.Types.ObjectId(); const oldOwner = new mongoose.Types.ObjectId(); const newOwner = new mongoose.Types.ObjectId();
  let lead = new Lead({ _id: id, customerName: "Test", mobileNumber: "9000000001", assignedSalesPerson: oldOwner, assignmentWorkspace: new mongoose.Types.ObjectId(), leadStatus: "Assigned", requirementDescription: "Private original", requirementDescriptionI18n: { sourceLanguage: "en", en: "Private English", zhCN: "旧内容" } });
  lead.populate = async function () { return this; };
  const archives = [];
  t.mock.method(events, "ensureNotificationIndexes", async () => {});
  t.mock.method(events, "notifyAdminsInTransaction", async () => {});
  t.mock.method(events, "notifySalesExecutiveInTransaction", async () => {});
  t.mock.method(Lead.db, "transaction", async fn => fn({}));
  t.mock.method(User, "findOne", query => ({ select() { return this; }, session() { return this; }, lean: async () => String(query._id) === String(oldOwner) ? { _id: oldOwner, role: "Admin" } : { _id: newOwner, role: "Sales Executive" } }));
  t.mock.method(LeadWorkspaceArchive, "create", async ([archive]) => { archives.push(archive); });
  t.mock.method(LeadActivity, "create", async ([activity]) => [{ ...activity, _id: new mongoose.Types.ObjectId() }]);
  t.mock.method(LeadActivity, "insertMany", async records => records.map(record => ({ ...record, _id: new mongoose.Types.ObjectId() })));
  t.mock.method(Lead, "findOne", () => ({ session: async () => lead }));
  t.mock.method(Lead, "findOneAndUpdate", async (filter, update) => { lead.set(update.$set); for (const key of Object.keys(update.$unset || {})) lead.set(key, undefined); return lead; });
  t.mock.method(Lead, "find", () => ({ session() { return this; }, lean: async () => [lead.toObject()] }));
  t.mock.method(Lead, "updateMany", async (filter, update) => { lead.set(update.$set); return { matchedCount: 1 }; });
  t.mock.method(Lead, "updateOne", async (filter, update) => { lead.set(update.$set); for (const key of Object.keys(update.$unset || {})) lead.set(key, undefined); });
  const res = response(); await controller.updateLead({ user: { role: "Admin", id: oldOwner }, params: { id: String(id) }, body: { assignedSalesPerson: String(newOwner), requirementDescriptionI18n: { en: "Private English", zhCN: "旧内容", sourceLanguage: "en" } } }, res);
  assert.equal(res.code, 200); assert.equal(res.body.data.requirementDescription, undefined); assert.equal(res.body.data.requirementDescriptionI18n, undefined);
  assert.equal(archives[0].snapshot.requirementDescriptionI18n.zhCN, "旧内容");
  lead.set({ assignedSalesPerson: oldOwner, requirementDescription: "Bulk original", requirementDescriptionI18n: { en: "Bulk English", zhCN: "批量旧内容" } });
  const bulk = response(); await controller.bulkAssignLeads({ user: { role: "Admin", id: oldOwner }, leadVisibility: { all: true }, body: { leadIds: [String(id)], assigneeId: String(newOwner) } }, bulk);
  assert.equal(bulk.code, 200); assert.equal(lead.requirementDescription, undefined); assert.equal(lead.toObject().requirementDescriptionI18n, undefined);
  assert.equal(archives[1].snapshot.requirementDescriptionI18n.zhCN, "批量旧内容");
});

test("legacy isolation archives translation metadata and removes it from the current workspace", async (t) => {
  const id = new mongoose.Types.ObjectId(); const owner = new mongoose.Types.ObjectId();
  const legacy = { _id: id, assignedSalesPerson: owner, assignmentWorkspace: null, requirementDescription: "Old original", requirementDescriptionI18n: { en: "Old English", zhCN: "旧译文" } };
  let archived, change, nextCalled = false;
  t.mock.method(User, "findOne", () => ({ select() { return this; }, lean: async () => ({ _id: owner, role: "Sales Executive" }) }));
  t.mock.method(Lead, "find", () => ({ select() { return this; }, lean: async () => [{ _id: id }] }));
  t.mock.method(Lead, "findOne", () => ({ session() { return this; }, lean: async () => legacy }));
  t.mock.method(Lead.db, "transaction", async fn => fn({}));
  t.mock.method(LeadWorkspaceArchive, "create", async ([item]) => { archived = item; });
  t.mock.method(Lead, "updateOne", async (filter, update) => { change = update; });
  await ensureLegacyWorkspaces({ user: { id: owner } }, response(), () => { nextCalled = true; });
  assert.equal(nextCalled, true); assert.equal(archived.snapshot.requirementDescriptionI18n.zhCN, "旧译文");
  assert.equal(change.$unset.requirementDescription, 1); assert.equal(change.$unset.requirementDescriptionI18n, 1);
});
