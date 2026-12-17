const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { createServer } = require("node:http");
const { once } = require("node:events");
const { after, before, beforeEach, test } = require("node:test");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const XLSX = require("xlsx");
const { startIsolatedMongo } = require("./isolated-mongo");

const password = "crm-test-fixture-password";
const secret = randomBytes(32).toString("hex");
const missingId = () => new mongoose.Types.ObjectId().toString();
let stopMongo, server, appUrl, Lead, LeadActivity, User, users;

before(async () => {
  process.env.JWT_SECRET = secret;
  stopMongo = await startIsolatedMongo();
  const app = require("../src/app");
  Lead = require("../src/models/Lead");
  LeadActivity = require("../src/models/LeadActivity");
  User = require("../src/models/User");
  await Promise.all([Lead.createIndexes(), LeadActivity.createIndexes(), User.createIndexes()]);

  server = createServer(app);
  const listening = once(server, "listening");
  server.listen(0, "127.0.0.1");
  await listening;
  appUrl = `http://127.0.0.1:${server.address().port}`;

  users = {};
  for (const [key, role] of [
    ["admin", "Admin"], ["leader", "Team Leader"],
    ["salesA", "Sales Executive"], ["salesB", "Sales Executive"],
    ["inactive", "Sales Executive"],
  ]) {
    const user = await User.create({
      name: key, email: `${key.toLowerCase()}@example.test`, role, password,
      isActive: key !== "inactive",
    });
    users[key] = { id: String(user._id), email: user.email, name: user.name, role };
    const login = await request("POST", "/api/auth/login", null, {
      email: user.email, password, role,
    });
    expectStatus(login, key === "inactive" ? 403 : 200);
    if (key !== "inactive") {
      assert.equal(login.body.user.role, role);
      assert.ok(login.body.token);
      users[key].token = login.body.token;
    }
  }
}, { timeout: 35000 });

after(async () => {
  try {
    if (server?.listening) {
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  } finally {
    await stopMongo?.();
  }
});

beforeEach(async () => {
  await Promise.all([Lead.deleteMany({}), LeadActivity.deleteMany({})]);
  await User.updateMany({ _id: { $in: ["admin", "leader", "salesA", "salesB"].map(key => users[key].id) } }, {
    $set: { isActive: true },
  });
  await User.updateOne({ _id: users.admin.id }, { $set: { role: "Admin" } });
});

async function request(method, path, token, body) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  if (body !== undefined && !(body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(body);
  }
  const response = await fetch(appUrl + path, {
    method, headers, body, signal: AbortSignal.timeout(5000),
  });
  return { status: response.status, body: await response.json() };
}

function expectStatus(response, expected) {
  assert.equal(response.status, expected, JSON.stringify(response.body));
  assert.equal(response.body.success, expected < 400);
}

function leadData(overrides = {}) {
  return {
    customerName: "Test Customer", mobileNumber: "9000000001",
    leadStatus: "New", expectedStartDate: "2027-01-10",
    remarks: "Initial note", estimatedProjectBudget: 250000,
    requirements: { customerRequirements: "Kitchen", siteVisitRequired: true },
    ...overrides,
  };
}

function seed(overrides) {
  return Lead.create(leadData({ leadNumber: `TEST-${missingId()}`, ...overrides }));
}

const endpoint = id => `/api/leads/${id}`;
const create = (actor, payload = leadData()) => request("POST", "/api/leads", users[actor]?.token, payload);
const update = (id, actor, payload) => request("PUT", endpoint(id), users[actor]?.token, payload);
const bulk = (actor, payload) => request("PUT", "/api/leads/bulk-assignment", users[actor]?.token, payload);
const history = (id, actor) => request("GET", `${endpoint(id)}/activities`, users[actor]?.token);
const stored = id => Lead.findById(id).lean();
const events = id => LeadActivity.find({ leadId: id }).lean();

const descriptions = {
  LEAD_CREATED: "Lead created successfully",
  LEAD_UPDATED: "Lead information updated",
  LEAD_ASSIGNED: "Lead assigned to a different team member",
};

function assertEvent(event, id, actor, action, expectedChanges, description = descriptions[action]) {
  assert.ok(event, `Missing ${action}`);
  assert.ok(event.leadId instanceof mongoose.Types.ObjectId);
  assert.ok(event.performedBy instanceof mongoose.Types.ObjectId);
  assert.equal(String(event.leadId), String(id));
  assert.equal(String(event.performedBy), users[actor].id);
  assert.equal(event.action, action);
  assert.equal(event.description, description);
  assert.ok(event.createdAt instanceof Date);
  assert.ok(event.updatedAt instanceof Date);
  assert.ok(event.updatedAt >= event.createdAt);
  assert.deepEqual(
    event.changes.map(({ field, oldValue, newValue }) => [field, oldValue, newValue]).sort(),
    expectedChanges.slice().sort(),
  );
}

async function assertRejectedUpdate(id, actor, payload, status) {
  const beforeLead = await stored(id);
  const beforeEvents = await events(id);
  expectStatus(await update(id, actor, payload), status);
  assert.deepEqual(await stored(id), beforeLead);
  assert.deepEqual(await events(id), beforeEvents);
}

for (const withAssignee of [false, true]) {
  test(`createLead logs one creation (initial assignee: ${withAssignee})`, async () => {
    const response = await create("admin", leadData({
      assignedSalesPerson: withAssignee ? users.salesA.id : undefined,
    }));
    expectStatus(response, 201);
    assert.equal(response.body.message, "Lead created successfully");
    const id = response.body.data._id;
    assert.ok(await stored(id));
    assert.equal(await Lead.countDocuments(), 1);
    const records = await events(id);
    assert.equal(records.length, withAssignee ? 3 : 1);
    assert.equal((await stored(id)).leadStatus, withAssignee ? "Assigned" : "New");
    assertEvent(records.find((record) => record.action === "LEAD_CREATED"), id, "admin", "LEAD_CREATED", []);
    if (withAssignee) {
      assertEvent(records.find((record) => record.action === "LEAD_ASSIGNED"), id, "admin", "LEAD_ASSIGNED", [["assignedSalesPerson", null, users.salesA.id]], "Lead assigned at creation");
      assertEvent(records.find((record) => record.action === "LEAD_UPDATED"), id, "admin", "LEAD_UPDATED", [["leadStatus", "New", "Assigned"]], "Lead status updated on assignment");
    }
  });
}

test("createLead rejects invalid and unauthorized requests without writes", async () => {
  expectStatus(await create("salesA"), 403);
  expectStatus(await create("leader"), 403);
  expectStatus(await create(null), 401);
  for (const payload of [
    leadData({ customerName: undefined }), leadData({ mobileNumber: undefined }),
    leadData({ requirements: [] }), leadData({ assignedSalesPerson: "invalid" }),
  ]) {
    expectStatus(await create("admin", payload), 400);
  }
  assert.equal(await Lead.countDocuments(), 0);
  assert.equal(await LeadActivity.countDocuments(), 0);
});

const changes = [
  ["leadStatus", { leadStatus: "Won" }, "New", "Won"],
  ["expectedStartDate", { expectedStartDate: "2027-02-01" },
    "2027-01-10T00:00:00.000Z", "2027-02-01T00:00:00.000Z"],
  ["remarks", { remarks: "Site visit booked" }, "Initial note", "Initial note\nSite visit booked"],
  ["requirements.customerRequirements", { requirements: { customerRequirements: "Kitchen and wardrobes" } },
    "Kitchen", "Kitchen and wardrobes"],
];

for (const actor of ["admin", "salesA"]) {
  for (const [field, payload, oldValue, newValue] of changes) {
    test(`updateLead records ${field} changed by ${actor}`, async () => {
      const { id } = await seed({ assignedSalesPerson: users.salesA.id });
      expectStatus(await update(id, actor, payload), 200);
      const records = await events(id);
      assert.equal(records.length, 1);
      assertEvent(records[0], id, actor, "LEAD_UPDATED", [[field, oldValue, newValue]]);
      const value = field.split(".").reduce((current, key) => current[key], await stored(id));
      assert.equal(value instanceof Date ? value.toISOString() : value, newValue);
    });
  }
}

test("updateLead combines four changes and suppresses normalized no-op activity", async () => {
  const { id } = await seed({ assignedSalesPerson: users.salesA.id });
  const payload = Object.assign({}, ...changes.map(([, value]) => value));
  expectStatus(await update(id, "salesA", payload), 200);
  for (const noOp of [{ ...payload, remarks: "" }, {}, {
    remarks: "  ", expectedStartDate: "2027-02-01T00:00:00.000Z",
  }]) {
    expectStatus(await update(id, "salesA", noOp), 200);
  }
  assert.equal((await stored(id)).requirements.siteVisitRequired, true);
  const records = await events(id);
  assert.equal(records.length, 1);
  assertEvent(records[0], id, "salesA", "LEAD_UPDATED",
    changes.map(([field, , oldValue, newValue]) => [field, oldValue, newValue]));
});

test("updateLead logs absent and cleared dates as null", async () => {
  const { id } = await seed({ expectedStartDate: undefined });
  expectStatus(await update(id, "admin", { expectedStartDate: "2027-02-01" }), 200);
  expectStatus(await update(id, "admin", { expectedStartDate: null }), 200);
  assert.equal((await stored(id)).expectedStartDate, null);
  const records = await events(id);
  assert.equal(records.length, 2);
  assertEvent(records.find(event => event.changes[0].oldValue === null), id, "admin", "LEAD_UPDATED",
    [["expectedStartDate", null, "2027-02-01T00:00:00.000Z"]]);
  assertEvent(records.find(event => event.changes[0].newValue === null), id, "admin", "LEAD_UPDATED",
    [["expectedStartDate", "2027-02-01T00:00:00.000Z", null]]);
});

test("updateLead rejects invalid requirements and forbidden Sales Executive updates", async () => {
  const { id } = await seed({ assignedSalesPerson: users.salesA.id });
  await assertRejectedUpdate(id, "salesA", { requirements: { customerRequirements: 1 } }, 400);
  await assertRejectedUpdate(id, "salesA", { requirements: { expectedCompletionDate: "2027-02-30" } }, 400);
  await assertRejectedUpdate(id, "salesA", { requirements: { numberOfRooms: -1 } }, 400);
  await assertRejectedUpdate(id, "salesA", { customerName: "Changed name" }, 403);
  await assertRejectedUpdate(id, "salesA", { assignedSalesPerson: users.salesB.id }, 403);
  await assertRejectedUpdate(id, "salesB", { remarks: "Denied" }, 404);
  await assertRejectedUpdate(id, "leader", { remarks: "Denied" }, 404);
});

test("Admin drawer limits updates to Overview fields while the separate edit route stays writable", async () => {
  const { id } = await seed();
  const payload = { customerName: "Changed through Admin form", requirements: { customerRequirements: "Wardrobes" } };
  expectStatus(await request("PUT", `${endpoint(id)}/drawer`, users.admin.token, payload), 403);
  assert.equal((await stored(id)).customerName, "Test Customer");
  assert.deepEqual(await events(id), []);

  expectStatus(await update(id, "admin", payload), 200);
  const [record] = await events(id);
  assertEvent(record, id, "admin", "LEAD_UPDATED", [
    ["customerName", "Test Customer", payload.customerName],
    ["requirements.customerRequirements", "Kitchen", "Wardrobes"],
  ]);
  expectStatus(await history(id, "admin"), 200);
});

test("Requirements saves audit nested values for Admin and the assigned Sales Executive only", async () => {
  const { id } = await seed({ assignedSalesPerson: users.salesA.id });
  const teamLead = await seed({ assignedSalesPerson: users.leader.id });
  const adminChanges = { requirements: {
    customerRequirements: "Kitchen and wardrobes",
    numberOfRooms: 2,
    expectedCompletionDate: "2028-02-29",
  } };
  const salesChanges = { requirements: { numberOfRooms: 3, siteVisitRequired: false } };

  await assertRejectedUpdate(id, "salesB", adminChanges, 404);
  await assertRejectedUpdate(teamLead.id, "leader", adminChanges, 403);
  expectStatus(await update(id, "admin", adminChanges), 200);
  expectStatus(await update(id, "salesA", salesChanges), 200);
  expectStatus(await update(id, "salesA", salesChanges), 200);

  const records = await events(id);
  assert.equal(records.length, 2);
  assertEvent(records.find(record => String(record.performedBy) === users.admin.id),
    id, "admin", "LEAD_UPDATED", [
      ["requirements.customerRequirements", "Kitchen", "Kitchen and wardrobes"],
      ["requirements.numberOfRooms", null, 2],
      ["requirements.expectedCompletionDate", null, "2028-02-29T00:00:00.000Z"],
    ]);
  assertEvent(records.find(record => String(record.performedBy) === users.salesA.id),
    id, "salesA", "LEAD_UPDATED", [
      ["requirements.numberOfRooms", 2, 3],
      ["requirements.siteVisitRequired", true, false],
    ]);
  const updated = await stored(id);
  assert.equal(updated.requirements.customerRequirements, "Kitchen and wardrobes");
  assert.equal(updated.requirements.numberOfRooms, 3);
  assert.equal(updated.requirements.siteVisitRequired, false);
  assert.equal(updated.leadStatus, "New");
  assert.equal(updated.remarks, "Initial note");
});

test("Project type changes preserve requirements and record only actual field changes", async () => {
  const residential = "Residential Interior Design";
  const commercial = "Commercial Interior Design";
  const wooden = "Wooden & Modular Furniture Work";
  const created = await create("admin", leadData({ projectType: residential, assignedSalesPerson: users.salesA.id }));
  expectStatus(created, 201);
  const id = created.body.data._id;
  assert.equal(created.body.data.projectType, residential);

  const requirements = {
    propertyName: "Sample Property", siteLocation: "42 Sample Road",
    areaSqFt: 1200.5, numberOfFloors: 2, projectScope: "Full Interior",
    expectedCompletionDate: "2028-02-29", siteVisitRequired: false, designRequired: true,
    otherBedrooms: 3, livingRoom: true,
  };
  expectStatus(await update(id, "salesA", { requirements }), 200);
  expectStatus(await update(id, "salesA", { requirements }), 200);
  assert.equal((await events(id)).length, 2);
  const changes = Object.entries(requirements).map(([field, value]) => [
    `requirements.${field}`,
    field === "siteVisitRequired" ? true : null,
    field === "expectedCompletionDate" ? "2028-02-29T00:00:00.000Z" : value,
  ]);
  assertEvent((await events(id)).find(event => event.action === "LEAD_UPDATED"), id, "salesA", "LEAD_UPDATED", changes);

  expectStatus(await update(id, "admin", { projectType: commercial, requirements: { workstations: 12, commercialPropertyType: "Office" } }), 200);
  expectStatus(await update(id, "admin", { projectType: wooden, requirements: { kitchenCabinets: true } }), 200);
  expectStatus(await update(id, "admin", { projectType: residential }), 200);
  const reloaded = await request("GET", endpoint(id), users.salesA.token);
  expectStatus(reloaded, 200);
  assert.equal(reloaded.body.data.projectType, residential);
  assert.deepEqual(reloaded.body.data.requirements, {
    falseCeiling: false, flooring: false, electricalWork: false, civilWork: false, modularKitchen: false,
    customerRequirements: "Kitchen", ...requirements, expectedCompletionDate: "2028-02-29T00:00:00.000Z",
    workstations: 12, commercialPropertyType: "Office", kitchenCabinets: true,
  });
  await assertRejectedUpdate(id, "salesB", { requirements: { designRequired: false } }, 404);
});

test("Requirements rejects invalid field types, choices and paths and retains legacy project types", async () => {
  const legacy = "Custom historic project";
  const { _id: id } = await seed({ projectType: legacy });
  expectStatus(await update(id, "admin", { projectType: legacy, requirements: { siteLocation: "New address" } }), 200);
  assert.equal((await stored(id)).projectType, legacy);
  await assertRejectedUpdate(id, "admin", { projectType: "Unknown selection" }, 400);
  for (const requirements of [
    { numberOfFloors: "2" }, { numberOfFloors: 1.5 }, { kitchenCabinets: "false" },
    { designRequired: 0 }, { projectScope: "Unknown" }, { commercialPropertyType: "Unknown" },
    { expectedCompletionDate: "2027-02-29" }, { propertyName: {} },
    { "areaSqFt.extra": 500 }, { $set: { areaSqFt: 500 } }, { estimatedProjectBudget: 500 },
  ]) {
    await assertRejectedUpdate(id, "admin", { requirements }, 400);
  }
});

test("Checkbox changes preserve quantities and track effective selections alongside Property Type", async () => {
  const lead = await seed({
    assignedSalesPerson: users.salesA.id,
    propertyType: "Commercial",
    projectType: "Commercial Interior Design",
    requirements: { workstations: 12, otherBedrooms: 3, conferenceRoom: true },
  });
  const id = lead._id;
  const payload = {
    propertyType: "Office",
    projectType: "Wooden & Modular Furniture Work",
    requirements: { workSelections: { workstations: false, cabins: true }, conferenceRoom: false },
  };
  await assertRejectedUpdate(id, "salesB", payload, 404);
  expectStatus(await update(id, "salesA", payload), 200);
  expectStatus(await update(id, "admin", payload), 200);
  const [event] = await events(id);
  assert.equal((await events(id)).length, 1);
  assertEvent(event, id, "salesA", "LEAD_UPDATED", [
    ["propertyType", "Commercial", "Office"],
    ["projectType", "Commercial Interior Design", "Wooden & Modular Furniture Work"],
    ["requirements.workSelections.workstations", true, false],
    ["requirements.workSelections.cabins", false, true],
    ["requirements.conferenceRoom", true, false],
  ]);
  const reloaded = await request("GET", endpoint(id), users.salesA.token);
  expectStatus(reloaded, 200);
  assert.equal(reloaded.body.data.propertyType, "Office");
  assert.equal(reloaded.body.data.projectType, "Wooden & Modular Furniture Work");
  assert.equal(reloaded.body.data.requirements.workstations, 12);
  assert.equal(reloaded.body.data.requirements.otherBedrooms, 3);
  assert.deepEqual(reloaded.body.data.requirements.workSelections, { workstations: false, cabins: true });
  expectStatus(await update(id, "salesA", { requirements: { workSelections: { workstations: true } } }), 200);
  const updated = await stored(id);
  assert.equal(updated.requirements.workstations, 12);
  assert.deepEqual(updated.requirements.workSelections, { workstations: true, cabins: true });
  for (const propertyType of ["Residential", "Villa"]) {
    const changed = await update(id, "admin", { propertyType });
    expectStatus(changed, 200);
    assert.equal(changed.body.data.propertyType, propertyType);
    assert.equal(changed.body.data.projectType, "Wooden & Modular Furniture Work");
    assert.deepEqual(changed.body.data.requirements.workSelections, { workstations: true, cabins: true });
  }
  await assertRejectedUpdate(id, "salesA", { propertyType: "Invalid Property Type" }, 400);
  await assertRejectedUpdate(id, "salesA", { requirements: { workSelections: { cabins: 1 } } }, 400);
  await assertRejectedUpdate(id, "salesA", { requirements: { workSelections: { designRequired: true } } }, 400);
});

test("Previously misfiled Property Types survive unrelated changes and can be corrected explicitly", async () => {
  const legacyPropertyType = "Commercial Interior Design";
  const projectType = "Wooden & Modular Furniture Work";
  const { _id: id } = await seed({ propertyType: "Office", projectType, assignedSalesPerson: users.salesA.id });
  await Lead.collection.updateOne({ _id: id }, { $set: { propertyType: legacyPropertyType } });

  const retained = await update(id, "salesA", { propertyType: legacyPropertyType, requirements: { kitchenCabinets: true } });
  expectStatus(retained, 200);
  assert.equal(retained.body.data.propertyType, legacyPropertyType);
  assert.equal(retained.body.data.projectType, projectType);
  assertEvent((await events(id))[0], id, "salesA", "LEAD_UPDATED", [
    ["requirements.kitchenCabinets", null, true],
  ]);

  await assertRejectedUpdate(id, "salesA", { propertyType: "Residential Interior Design" }, 400);
  expectStatus(await create("admin", leadData({ propertyType: legacyPropertyType })), 400);
  const corrected = await update(id, "salesA", { propertyType: "Villa" });
  expectStatus(corrected, 200);
  assert.equal(corrected.body.data.projectType, projectType);
  assert.equal(corrected.body.data.requirements.kitchenCabinets, true);
  const correction = (await events(id)).find(event => event.changes.some(change => change.field === "propertyType"));
  assertEvent(correction, id, "salesA", "LEAD_UPDATED", [["propertyType", legacyPropertyType, "Villa"]]);
});

test("Admin can save all four Overview fields on another user's lead", async () => {
  const { id } = await seed({ assignedSalesPerson: users.salesA.id });
  const payload = {
    leadStatus: "Contacted", assignedSalesPerson: users.leader.id,
    expectedStartDate: "2027-02-01", remarks: "Site visit booked",
  };
  const path = `${endpoint(id)}/drawer`;
  expectStatus(await request("PUT", path, users.admin.token, payload), 200);
  expectStatus(await request("PUT", path, users.admin.token, { ...payload, leadStatus: "Assigned", remarks: "" }), 200);
  const records = await events(id);
  assert.equal(records.length, 2);
  assertEvent(records.find(record => record.action === "LEAD_UPDATED"), id, "admin", "LEAD_UPDATED",
    changes.slice(0, 3).map(([field, , oldValue, newValue]) => [field, oldValue, field === "leadStatus" ? "Assigned" : newValue]));
  assertEvent(records.find(record => record.action === "LEAD_ASSIGNED"), id, "admin", "LEAD_ASSIGNED", [
    ["assignedSalesPerson", users.salesA.id, users.leader.id],
  ]);
});

test("drawer lists eligible assignees for Admin and the assigned Sales Executive", async () => {
  const { id } = await seed({ assignedSalesPerson: users.salesA.id });
  const path = `${endpoint(id)}/drawer/assignees`;
  const response = await request("GET", path, users.salesA.token);
  expectStatus(response, 200);
  assert.deepEqual(response.body.data, ["leader", "salesA", "salesB"].map(key => ({
    _id: users[key].id, name: users[key].name, role: users[key].role,
  })));
  const adminResponse = await request("GET", path, users.admin.token);
  expectStatus(adminResponse, 200);
  assert.deepEqual(adminResponse.body.data, response.body.data);
  expectStatus(await request("GET", path, users.salesB.token), 404);
  expectStatus(await request("GET", path, users.leader.token), 403);
  expectStatus(await request("GET", path, null), 401);
});

test("drawer update lets an assigned Sales Executive update and transfer their lead", async () => {
  const { id } = await seed({ assignedSalesPerson: users.salesA.id });
  const path = `${endpoint(id)}/drawer`;
  const beforeLead = await stored(id);
  for (const payload of [
    { customerName: "Other", remarks: "Denied" },
    { mobileNumber: "9000000002" },
    { estimatedProjectBudget: 250000 },
    { projectType: "Other" },
    { requirements: { customerRequirements: "Other" } },
  ]) {
    expectStatus(await request("PUT", path, users.salesA.token, payload), 403);
  }
  expectStatus(await request("PUT", path, users.salesB.token, { remarks: "Denied" }), 404);
  expectStatus(await request("PUT", path, users.salesA.token, { assignedSalesPerson: users.inactive.id }), 400);
  assert.deepEqual(await stored(id), beforeLead);
  assert.deepEqual(await events(id), []);

  const payload = { leadStatus: "Won", expectedStartDate: "2027-02-01", remarks: "Site visit booked" };
  expectStatus(await request("PUT", path, users.salesA.token, payload), 200);
  expectStatus(await request("PUT", path, users.salesA.token, { ...payload, remarks: "" }), 200);
  const records = await events(id);
  assert.equal(records.length, 1);
  assertEvent(records[0], id, "salesA", "LEAD_UPDATED",
    changes.slice(0, 3).map(([field, , oldValue, newValue]) => [field, oldValue, newValue]));

  expectStatus(await request("PUT", path, users.salesA.token, {
    assignedSalesPerson: users.salesB.id,
  }), 200);
  assert.equal(String((await stored(id)).assignedSalesPerson), users.salesB.id);
  const assignments = (await events(id)).filter(record => record.action === "LEAD_ASSIGNED");
  assert.equal(assignments.length, 1);
  assertEvent(assignments[0], id, "salesA", "LEAD_ASSIGNED", [
    ["assignedSalesPerson", users.salesA.id, users.salesB.id],
  ]);
  expectStatus(await request("PUT", path, users.salesA.token, { remarks: "Denied" }), 404);
});

test("Team Leader can read an assigned drawer and its history but cannot save it", async () => {
  const assigned = await seed({ assignedSalesPerson: users.leader.id });
  const unassigned = await seed();
  expectStatus(await request("GET", endpoint(assigned.id), users.leader.token), 200);
  expectStatus(await request("GET", endpoint(unassigned.id), users.leader.token), 404);
  expectStatus(await history(assigned.id, "leader"), 200);
  expectStatus(await history(unassigned.id, "leader"), 404);
  expectStatus(await request("PUT", `${endpoint(assigned.id)}/drawer`, users.leader.token, { remarks: "Denied" }), 403);
  assert.equal((await stored(assigned.id)).remarks, "Initial note");
  assert.deepEqual(await events(assigned.id), []);
});

test("Sales Executive can finalize pending and legacy working leads, but cannot change a final status through either API", async () => {
  for (const [initial, target] of [["Pending", "Won"], ["Contacted", "Lost"], ["Follow-up", "Closed"]]) {
    const lead = await seed({ assignedSalesPerson: users.salesA.id, leadStatus: initial });
    expectStatus(await request("PUT", `${endpoint(lead.id)}/drawer`, users.salesA.token, { leadStatus: target }), 200);
    const records = await events(lead.id);
    assert.equal(records.length, 1);
    assertEvent(records[0], lead.id, "salesA", "LEAD_UPDATED", [["leadStatus", initial, target]]);
    await assertRejectedUpdate(lead.id, "salesA", { leadStatus: "Pending" }, 403);
    expectStatus(await request("PUT", `${endpoint(lead.id)}/drawer`, users.salesA.token, { leadStatus: "Won" === target ? "Lost" : "Won" }), 403);
    expectStatus(await request("PUT", `${endpoint(lead.id)}/drawer`, users.salesA.token, { remarks: "Progress note" }), 200);
    assert.equal((await stored(lead.id)).leadStatus, target);
  }
});

test("Sales Executive cannot set a progress status or change legacy Converted and unknown statuses", async () => {
  const working = await seed({ assignedSalesPerson: users.salesA.id, leadStatus: "Pending" });
  await assertRejectedUpdate(working.id, "salesA", { leadStatus: "Contacted" }, 400);
  for (const legacy of ["Converted", "Unrecognized legacy status"]) {
    const lead = await seed({ assignedSalesPerson: users.salesA.id });
    await Lead.collection.updateOne({ _id: lead._id }, { $set: { leadStatus: legacy } });
    await assertRejectedUpdate(lead.id, "salesA", { leadStatus: "Won" }, 403);
    expectStatus(await update(lead.id, "salesA", { remarks: "Still editable" }), 200);
  }
});

test("Admin and assigned Team Leader can correct final statuses while other fields remain restricted", async () => {
  const lead = await seed({ assignedSalesPerson: users.leader.id, leadStatus: "Won" });
  expectStatus(await request("PUT", `${endpoint(lead.id)}/drawer`, users.leader.token, { leadStatus: "Lost" }), 200);
  assertEvent((await events(lead.id))[0], lead.id, "leader", "LEAD_UPDATED", [["leadStatus", "Won", "Lost"]]);
  expectStatus(await request("PUT", `${endpoint(lead.id)}/drawer`, users.leader.token, { remarks: "Denied" }), 403);
  expectStatus(await update(lead.id, "admin", { leadStatus: "Pending" }), 200);
  assert.equal((await stored(lead.id)).leadStatus, "Pending");
  const other = await seed({ assignedSalesPerson: users.salesA.id, leadStatus: "Won" });
  expectStatus(await request("PUT", `${endpoint(other.id)}/drawer`, users.leader.token, { leadStatus: "Lost" }), 404);
});

test("concurrent final status updates by a Sales Executive cannot overwrite each other", async () => {
  const lead = await seed({ assignedSalesPerson: users.salesA.id, leadStatus: "Pending" });
  const outcomes = await Promise.all(["Won", "Lost"].map((leadStatus) => request("PUT", `${endpoint(lead.id)}/drawer`, users.salesA.token, { leadStatus })));
  assert.deepEqual(outcomes.map((result) => result.status).sort(), [200, 403]);
  assert.equal((await events(lead.id)).length, 1);
});

for (const field of ["remarks", "customerName", "assignedSalesPerson"]) {
  test(`updateLead must reject Team Leader changes to ${field} on a directly assigned lead`, async () => {
    const { id } = await seed({ assignedSalesPerson: users.leader.id });
    const beforeLead = await stored(id);
    const value = field === "assignedSalesPerson" ? users.salesB.id : "Team Leader edit";
    const response = await update(id, "leader", { [field]: value });
    const state = await stored(id);
    assert.deepEqual([response.status, String(state[field]), (await events(id)).length],
      [403, String(beforeLead[field]), 0]);
  });
}

test("updateLead logs changed assignment once and keeps mixed changes separate", async () => {
  const { id } = await seed({ assignedSalesPerson: users.salesA.id });
  const payload = { assignedSalesPerson: users.salesB.id, remarks: "Reassigned" };
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await update(id, "admin", attempt ? { ...payload, remarks: "" } : payload);
    expectStatus(response, 200);
    assert.equal(response.body.data.assignedSalesPerson._id, users.salesB.id);
  }
  assert.equal(String((await stored(id)).assignedSalesPerson), users.salesB.id);
  const records = await events(id);
  assert.equal(records.length, 2);
  assertEvent(records.find(event => event.action === "LEAD_ASSIGNED"), id, "admin", "LEAD_ASSIGNED",
    [["assignedSalesPerson", users.salesA.id, users.salesB.id]]);
  assertEvent(records.find(event => event.action === "LEAD_UPDATED"), id, "admin", "LEAD_UPDATED",
    [["remarks", "Initial note", "Initial note\nReassigned"], ["leadStatus", "New", "Assigned"]]);
});

test("updateLead tracks assignment from null and explicit unassignment", async () => {
  const { id } = await seed();
  await assertRejectedUpdate(id, "admin", { assignedSalesPerson: "invalid" }, 400);
  expectStatus(await update(id, "admin", { assignedSalesPerson: users.salesA.id }), 200);
  expectStatus(await update(id, "admin", { assignedSalesPerson: "" }), 200);
  assert.equal(String((await stored(id)).assignedSalesPerson), users.salesA.id);
  expectStatus(await update(id, "admin", { assignedSalesPerson: null }), 200);
  assert.equal((await stored(id)).assignedSalesPerson, null);
  const records = await events(id);
  assert.equal(records.length, 3);
  for (const [previous, next] of [[null, users.salesA.id], [users.salesA.id, null]]) {
    assertEvent(records.find(event => event.action === "LEAD_ASSIGNED" && event.changes[0].oldValue === previous), id, "admin", "LEAD_ASSIGNED",
      [["assignedSalesPerson", previous, next]]);
  }
});

for (const target of ["missing", "inactive", "admin"]) {
  test(`updateLead must reject a single assignment when the target is ${target}`, async () => {
    const { id } = await seed({ assignedSalesPerson: users.salesA.id });
    const response = await update(id, "admin", { assignedSalesPerson: users[target]?.id ?? missingId() });
    assert.deepEqual([response.status, String((await stored(id)).assignedSalesPerson), (await events(id)).length],
      [400, users.salesA.id, 0]);
  });
}

for (const actor of ["admin", "salesA", "leader"]) {
  test(`updateLead blocks a changed or cleared estimatedProjectBudget for ${actor}`, async () => {
    const { id } = await seed({ assignedSalesPerson: users[actor].id });
    for (const budget of [275000, null, ""]) {
      await assertRejectedUpdate(id, actor, { estimatedProjectBudget: budget, remarks: "Denied" }, 403);
    }
    await assertRejectedUpdate(id, actor, { estimatedProjectBudget: "invalid" }, 400);
  });
}

for (const actor of ["admin", "salesA"]) {
  test(`updateLead accepts equal and unset budget representations for ${actor}`, async () => {
    const { id } = await seed({ assignedSalesPerson: users[actor].id });
    for (const [index, budget] of [250000, "250000"].entries()) {
      expectStatus(await update(id, actor, { estimatedProjectBudget: budget, remarks: index ? "" : "Confirmed" }), 200);
      expectStatus(await update(id, actor, { estimatedProjectBudget: budget }), 200);
    }
    const records = await events(id);
    assert.equal(records.length, 1);
    assertEvent(records[0], id, actor, "LEAD_UPDATED", [["remarks", "Initial note", "Initial note\nConfirmed"]]);
    assert.equal((await stored(id)).estimatedProjectBudget, 250000);
    const unset = await seed({ assignedSalesPerson: users[actor].id, estimatedProjectBudget: undefined });
    for (const [index, budget] of [null, ""].entries()) {
      expectStatus(await update(unset.id, actor, { estimatedProjectBudget: budget, remarks: index ? "" : "Confirmed" }), 200);
    }
    assert.equal((await stored(unset.id)).estimatedProjectBudget, undefined);
    assert.equal((await events(unset.id)).length, 1);
  });
}

for (const operator of ["$set", "$unset", "$inc"]) {
  test(`updateLead must reject ${operator} request keys at the budget protection boundary`, async () => {
    const { id } = await seed({ assignedSalesPerson: users.salesA.id });
    const response = await update(id, "admin", { estimatedProjectBudget: 250000, [operator]: {} });
    assert.deepEqual([response.status, (await stored(id)).estimatedProjectBudget, (await events(id)).length],
      [400, 250000, 0]);
  });
}

for (const target of ["leader", "salesB"]) {
  test(`bulkAssignLeads counts unique matched leads and logs only changes to ${target}`, async () => {
    const first = await seed();
    const second = await seed({ assignedSalesPerson: users.salesA.id });
    const third = await seed({ assignedSalesPerson: users[target].id });
    const payload = {
      leadIds: [first.id, second.id, third.id, first.id.toUpperCase()],
      assigneeId: users[target].id,
    };
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await bulk("admin", payload);
      expectStatus(response, 200);
      assert.deepEqual(response.body.data, {
        assignedCount: 3,
        assignedSalesPerson: {
          _id: users[target].id, name: users[target].name,
          email: users[target].email, role: users[target].role,
        },
      });
    }
    for (const [id, oldValue] of [[first.id, null], [second.id, users.salesA.id]]) {
      const records = await events(id);
      assert.equal(records.length, 2);
      assertEvent(records.find((record) => record.action === "LEAD_ASSIGNED"), id, "admin", "LEAD_ASSIGNED",
        [["assignedSalesPerson", oldValue, users[target].id]], "Lead assigned through bulk assignment");
      assertEvent(records.find((record) => record.action === "LEAD_UPDATED"), id, "admin", "LEAD_UPDATED", [["leadStatus", "New", "Assigned"]], "Lead status updated on assignment");
    }
    for (const id of [first.id, second.id, third.id]) {
      assert.equal(String((await stored(id)).assignedSalesPerson), users[target].id);
    }
    assert.deepEqual(await events(third.id), []);
  });
}

test("bulkAssignLeads rejects unauthorized actors, malformed requests and invalid targets", async () => {
  const { id } = await seed();
  const payload = { leadIds: [id], assigneeId: users.salesB.id };
  for (const actor of ["leader", "salesA"]) expectStatus(await bulk(actor, payload), 403);
  for (const invalid of [
    { leadIds: [] }, { leadIds: ["invalid"] }, { assigneeId: "invalid" },
    { assigneeId: users.admin.id }, { assigneeId: users.inactive.id }, { assigneeId: missingId() },
  ]) {
    expectStatus(await bulk("admin", { ...payload, ...invalid }), 400);
  }
  expectStatus(await bulk("admin", { ...payload, leadIds: [id, missingId()] }), 404);
  assert.equal((await stored(id)).assignedSalesPerson, undefined);
  assert.deepEqual(await events(id), []);
});

test("getLeadActivities validates authentication and lead IDs", async () => {
  const { id } = await seed();
  expectStatus(await history(id, null), 401);
  const claims = { id: users.admin.id, role: "Admin" };
  for (const token of [jwt.sign(claims, secret, { expiresIn: -1 }), jwt.sign(claims, randomBytes(32))]) {
    expectStatus(await request("GET", `${endpoint(id)}/activities`, token), 401);
  }
  expectStatus(await history("invalid", "admin"), 400);
  expectStatus(await history(missingId(), "admin"), 404);
});

test("getLeadActivities applies current direct assignment to each role", async () => {
  const leads = {};
  for (const owner of ["salesA", "salesB", "leader", "unassigned"]) {
    leads[owner] = await seed({ assignedSalesPerson: users[owner]?.id });
    expectStatus(await history(leads[owner].id, "admin"), 200);
  }
  for (const actor of ["salesA", "salesB", "leader"]) {
    for (const [owner, lead] of Object.entries(leads)) {
      expectStatus(await history(lead.id, actor), actor === owner ? 200 : 404);
    }
  }
  const response = await history(leads.unassigned.id, "admin");
  assert.deepEqual(response.body, { success: true, totalActivities: 0, data: [] });
});

test("getLeadActivities returns only the requested history newest first with projected actors", async () => {
  const { id } = await seed({ assignedSalesPerson: users.salesA.id });
  const other = await seed();
  const seeded = await LeadActivity.create([
    { leadId: id, performedBy: users.admin.id, action: "LEAD_CREATED", createdAt: new Date("2027-01-01") },
    { leadId: id, performedBy: users.salesA.id, action: "LEAD_UPDATED", createdAt: new Date("2027-01-02") },
    { leadId: other.id, performedBy: users.admin.id, action: "LEAD_CREATED", createdAt: new Date("2027-01-03") },
  ]);
  const response = await history(id, "salesA");
  expectStatus(response, 200);
  assert.equal(response.body.totalActivities, 2);
  assert.deepEqual(response.body.data.map(record => record._id), [seeded[1].id, seeded[0].id]);
  assert.deepEqual(response.body.data.map(record => record.performedBy), ["salesA", "admin"].map(key => ({
    _id: users[key].id, name: users[key].name, email: users[key].email, role: users[key].role,
  })));
  expectStatus(await update(id, "admin", { assignedSalesPerson: users.salesB.id }), 200);
  expectStatus(await history(id, "salesA"), 404);
  const reassigned = await history(id, "salesB");
  expectStatus(reassigned, 200);
  assert.equal(reassigned.body.totalActivities, 4);
});

test("getLeadActivities returns tied timestamps and reflects actor changes", async () => {
  const { id } = await seed();
  const createdAt = new Date("2027-01-01");
  const actor = await User.create({ name: "Original", email: "actor@example.test", password, role: "Admin" });
  const rows = await LeadActivity.create(["LEAD_CREATED", "LEAD_UPDATED"].map(action => ({
    leadId: id, action, performedBy: actor.id, createdAt,
  })));
  await User.updateOne({ _id: actor.id }, { $set: { name: "Renamed" } });
  const renamed = await history(id, "admin");
  expectStatus(renamed, 200);
  assert.deepEqual(new Set(renamed.body.data.map(record => record._id)), new Set(rows.map(row => row.id)));
  assert.ok(renamed.body.data.every(record => record.performedBy.name === "Renamed"));
  await User.deleteOne({ _id: actor.id });
  const removed = await history(id, "admin");
  expectStatus(removed, 200);
  assert.deepEqual(removed.body.data.map(record => record.performedBy), [null, null]);
});

test("authMiddleware must reject an existing token after account deactivation", async () => {
  const { id } = await seed({ assignedSalesPerson: users.salesA.id });
  await User.updateOne({ _id: users.salesA.id }, { $set: { isActive: false } });
  const response = await history(id, "salesA");
  assert.ok([401, 403].includes(response.status), `Expected 401 or 403, received ${response.status}`);
});

test("authMiddleware must remove Admin access after a role change", async () => {
  const { id } = await seed();
  await User.updateOne({ _id: users.admin.id }, { $set: { role: "Sales Executive" } });
  const response = await history(id, "admin");
  assert.ok([401, 403, 404].includes(response.status), `Expected access denial, received ${response.status}`);
});

test("createLead keeps lead and audit writes consistent when activity creation fails", async t => {
  const failure = t.mock.method(LeadActivity, "create", async () => { throw new Error("Injected audit failure"); });
  expectStatus(await create("admin"), 500);
  failure.mock.restore();
  const afterFailure = [await Lead.countDocuments(), await LeadActivity.countDocuments()];
  expectStatus(await create("admin"), 201);
  assert.deepEqual([afterFailure, await Lead.countDocuments(), await LeadActivity.countDocuments()],
    [[0, 0], 1, 1]);
});

test("updateLead keeps both audit writes and the lead consistent after the second audit write fails", async t => {
  const { id } = await seed({ assignedSalesPerson: users.salesA.id });
  const originalCreate = LeadActivity.create.bind(LeadActivity);
  const failure = t.mock.method(LeadActivity, "create", async (records, options) => {
    if (records.some(record => record.action === "LEAD_UPDATED")) {
      throw new Error("Injected update audit failure");
    }
    return originalCreate(records, options);
  });
  const change = { remarks: "Changed", assignedSalesPerson: users.salesB.id };
  expectStatus(await update(id, "admin", change), 500);
  failure.mock.restore();
  const afterFailure = await stored(id);
  const afterFailureAudit = (await events(id)).map(event => event.action);
  expectStatus(await update(id, "admin", change), 200);
  assert.deepEqual({
    remarksAfterFailure: afterFailure.remarks,
    assigneeAfterFailure: String(afterFailure.assignedSalesPerson),
    auditAfterFailure: afterFailureAudit,
    auditAfterRetry: (await events(id)).map(event => event.action).sort(),
  }, {
    remarksAfterFailure: "Initial note",
    assigneeAfterFailure: users.salesA.id,
    auditAfterFailure: [],
    auditAfterRetry: ["LEAD_ASSIGNED", "LEAD_UPDATED"],
  });
});

test("bulkAssignLeads preserves consistency and can be retried after an audit write failure", async t => {
  const first = await seed();
  const second = await seed({ assignedSalesPerson: users.salesA.id });
  const payload = { leadIds: [first.id, second.id], assigneeId: users.leader.id };
  const failure = t.mock.method(LeadActivity, "insertMany", async () => { throw new Error("Injected bulk audit failure"); });
  expectStatus(await bulk("admin", payload), 500);
  failure.mock.restore();
  const afterFailure = [first, second];
  const assignees = await Promise.all(afterFailure.map(async lead => String((await stored(lead.id)).assignedSalesPerson ?? "")));
  const auditAfterFailure = await LeadActivity.countDocuments();
  expectStatus(await bulk("admin", payload), 200);
  assert.deepEqual([assignees, auditAfterFailure, await LeadActivity.countDocuments()], [
    ["", users.salesA.id], 0, 4,
  ]);
});

test("updateLead concurrent assignments must form one consecutive audit history", async t => {
  const { id } = await seed({ assignedSalesPerson: users.salesA.id });
  const original = Lead.findOneAndUpdate.bind(Lead);
  let release;
  const ready = new Promise(resolve => { release = resolve; });
  let waiting = 0;
  t.mock.method(Lead, "findOneAndUpdate", async (...args) => {
    if (++waiting === 2) release();
    await ready;
    return original(...args);
  });
  const responses = await Promise.all([
    update(id, "admin", { assignedSalesPerson: users.salesB.id }),
    update(id, "admin", { assignedSalesPerson: users.leader.id }),
  ]);
  responses.forEach(response => expectStatus(response, 200));
  const records = (await events(id)).filter((record) => record.action === "LEAD_ASSIGNED");
  assert.equal(records.length, 2);
  const ending = String((await stored(id)).assignedSalesPerson);
  const last = records.find(record => record.changes[0].newValue === ending);
  const first = records.find(record => record !== last);
  assert.equal(first.changes[0].oldValue, users.salesA.id);
  assert.equal(last.changes[0].oldValue, first.changes[0].newValue,
    "Final assignment audit must start at the previous committed assignee");
});

test("bulkAssignLeads must avoid partial assignments when a lead disappears during the write", async t => {
  const first = await seed();
  const second = await seed();
  const original = Lead.updateMany.bind(Lead);
  t.mock.method(Lead, "updateMany", async (filter, changes, options) => {
    await Lead.deleteOne({ _id: second.id }).session(options.session);
    return original(filter, changes, options);
  });
  expectStatus(await bulk("admin", { leadIds: [first.id, second.id], assigneeId: users.leader.id }), 409);
  assert.deepEqual([(await stored(first.id)).assignedSalesPerson, (await events(first.id)).length], [undefined, 0]);
  assert.ok(await stored(second.id), "The transaction also rolls back the injected deletion");
});

test("createLead does not reuse existing lead numbers after deleting an earlier lead", async () => {
  const first = await create("admin");
  expectStatus(first, 201);
  expectStatus(await create("admin", leadData({ mobileNumber: "9000000002" })), 201);
  expectStatus(await request("DELETE", endpoint(first.body.data._id), users.admin.token), 200);
  expectStatus(await create("admin", leadData({ mobileNumber: "9000000003" })), 201);
});

test("createLead allocates unique numbers during concurrent creation", async t => {
  const original = Lead.create.bind(Lead);
  let release;
  const ready = new Promise(resolve => { release = resolve; });
  let waiting = 0;
  t.mock.method(Lead, "create", async (...args) => {
    if (++waiting === 2) release();
    await ready;
    return original(...args);
  });
  const responses = await Promise.all([
    create("admin"), create("admin", leadData({ mobileNumber: "9000000002" })),
  ]);
  assert.deepEqual(responses.map(response => response.status), [201, 201],
    JSON.stringify(responses.filter(response => response.status !== 201)));
  assert.equal(await LeadActivity.countDocuments(), 2);
});

test("importLeads currently creates a lead with an empty activity history", async () => {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    ["Customer Name", "Mobile Number"], ["Imported Customer", "9000000009"],
  ]), "Leads");
  const form = new FormData();
  const xlsx = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
  const file = new Blob([xlsx], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  form.append("file", file, "leads.xlsx");
  const response = await request("POST", "/api/leads/import", users.admin.token, form);
  assert.ok(response.status >= 200 && response.status < 300, JSON.stringify(response));
  const lead = await Lead.findOne({ mobileNumber: "9000000009" });
  assert.ok(lead);
  assert.deepEqual((await history(lead.id, "admin")).body, { success: true, totalActivities: 0, data: [] });
});

test("deleteLead currently retains existing activity records but hides their API history", async () => {
  const response = await create("admin");
  expectStatus(response, 201);
  const id = response.body.data._id;
  expectStatus(await request("DELETE", endpoint(id), users.admin.token), 200);
  assert.equal(await stored(id), null);
  assert.deepEqual((await events(id)).map(event => event.action), ["LEAD_CREATED"]);
  expectStatus(await history(id, "admin"), 404);
});


test("team lead endpoint is scoped to mapped executives and rejects other roles", async () => {
  await User.updateOne({ _id: users.salesA.id }, { $set: { teamLeader: users.leader.id } });
  try {
    const own = await seed({ assignedSalesPerson: users.leader.id, leadStatus: "New" });
    const member = await seed({ assignedSalesPerson: users.salesA.id, leadStatus: "Won" });
    const outsider = await seed({ assignedSalesPerson: users.salesB.id, leadStatus: "Lost" });
    const result = await request("GET", "/api/leads/team", users.leader.token);
    expectStatus(result, 200);
    assert.deepEqual(result.body.members.map((item) => item._id), [users.salesA.id]);
    assert.deepEqual(result.body.data.map((item) => item._id), [member.id]);
    assert.ok(!result.body.data.some((item) => [own.id, outsider.id].includes(item._id)));
    expectStatus(await request("GET", "/api/leads/team", users.salesA.token), 403);
    expectStatus(await request("GET", "/api/leads/team", users.admin.token), 403);
  } finally {
    await User.updateOne({ _id: users.salesA.id }, { $unset: { teamLeader: 1 } });
  }
});

test("only Admin can change a Sales Executive team leader mapping", async () => {
  try {
    expectStatus(await request("PUT", `/api/users/${users.salesA.id}`, users.salesA.token, { teamLeader: users.leader.id }), 403);
    expectStatus(await request("PUT", `/api/users/${users.salesA.id}`, users.admin.token, { teamLeader: users.salesB.id }), 400);
    expectStatus(await request("PUT", `/api/users/${users.salesA.id}`, users.admin.token, { teamLeader: users.leader.id }), 200);
    assert.equal(String((await User.findById(users.salesA.id)).teamLeader), users.leader.id);
    expectStatus(await request("PUT", `/api/users/${users.salesA.id}`, users.admin.token, { teamLeader: null }), 200);
    assert.equal((await User.findById(users.salesA.id)).teamLeader, undefined);
  } finally {
    await User.updateOne({ _id: users.salesA.id }, { $unset: { teamLeader: 1 } });
  }
});
