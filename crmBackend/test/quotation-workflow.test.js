const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createServer } = require("node:http");
const { once } = require("node:events");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { startIsolatedMongo } = require("./isolated-mongo");

test("quotation workflow retains approvals and enforces role locks", { timeout: 45000 }, async () => {
  const stopMongo = await startIsolatedMongo();
  let server;
  try {
    process.env.JWT_SECRET = "isolated-quotation-test-secret";
    const User = require("../src/models/User");
    const Role = require("../src/models/Role");
    await Role.create([
      { name: "Sales Executive", permissions: { "leads:viewAssigned": true, "quotations:addEstimates": true } },
      { name: "Team Leader", permissions: { "leads:viewAssigned": true, "quotations:addEstimates": true, "quotations:reviewEstimates": true } },
    ]);
    const Lead = require("../src/models/Lead");
    const Material = require("../src/models/Material");
    const Quotation = require("../src/models/Quotation");
    const Category = require("../src/models/MaterialCategory");
    const Subcategory = require("../src/models/MaterialSubcategory");
    const Configuration = require("../src/models/MeasurementConfiguration");
    await Promise.all([User.createIndexes(), Material.createIndexes(), Quotation.createIndexes()]);
    const admin = await User.create({ name: "Admin", email: "admin@quotation.test", password: "password123", role: "Admin" });
    const sales = await User.create({ name: "Sales", email: "sales@quotation.test", password: "password123", role: "Sales Executive" });
    const leader = await User.create({ name: "Leader", email: "leader@quotation.test", password: "password123", role: "Team Leader" });
    const lead = await Lead.create({ customerName: "Customer", mobileNumber: "1234567890", assignedSalesPerson: sales._id });
    const category = await Category.create({ categoryName: "Board & Panel Materials", createdBy: admin._id });
    const subcategory = await Subcategory.create({ categoryId: category._id, subcategoryName: "Board", createdBy: admin._id });
    await Configuration.create({ subcategoryId: subcategory._id, measurementType: "QUANTITY", fields: [{ fieldKey: "quantity", label: "Quantity", required: true }], formula: "quantity", resultUnit: "Sheet", createdBy: admin._id });
    const material = await Material.create({ materialName: "Board", materialCategory: "Board & Panel Materials", materialSubcategory: "Board", unitOfMeasurement: "Sheet", purchasePrice: 10, profitMarkup: 100, gstRate: 18, createdBy: admin._id });
    server = createServer(require("../src/app"));
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const base = `http://127.0.0.1:${server.address().port}/api/quotations`;
    async function request(user, method, path, body) {
      const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET);
      const result = await fetch(base + path, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(5000) });
      return { status: result.status, body: await result.json() };
    }
    const created = await request(sales, "POST", "", { leadId: String(lead._id), items: [{ materialId: String(material._id), quantity: 1, measurementValues: { quantity: 1 } }] });
    assert.equal(created.status, 201);
    const quotation = created.body.data;
    const assignedLead = await Lead.findById(lead._id).lean();
    assert.ok(assignedLead.assignmentWorkspace);
    const savedQuotation = await Quotation.findById(quotation._id).lean();
    assert.ok(assignedLead.assignmentWorkspace.equals(savedQuotation.assignmentWorkspace));
    const path = `/${quotation._id}`;
    const approved = await request(admin, "PATCH", `${path}/approve`, { expectedVersion: quotation.__v });
    assert.equal(approved.status, 200);
    assert.equal(approved.body.data.approvalHistory.length, 1);
    const edit = { expectedVersion: approved.body.data.__v, items: [{ itemId: quotation.items[0]._id, quantity: 2, estimatedRate: 20, measurementValues: { quantity: 2 } }] };
    assert.equal((await request(sales, "PUT", path, edit)).status, 403);
    const changed = await request(admin, "PUT", path, edit);
    assert.equal(changed.status, 200);
    assert.equal(changed.body.data.approvalStatus, "Pending");
    assert.equal(changed.body.data.everApproved, true);
    assert.equal(changed.body.data.approvalHistory.length, 1);
    const pendingEdit = { ...edit, expectedVersion: changed.body.data.__v };
    assert.equal((await request(sales, "PUT", path, pendingEdit)).status, 403);
    assert.equal((await request(leader, "PATCH", `${path}/approve`, { expectedVersion: changed.body.data.__v })).status, 404);
    await Lead.updateOne({ _id: lead._id }, { $set: { assignedSalesPerson: leader._id } });
    assert.equal((await request(sales, "PUT", path, pendingEdit)).status, 404);
    const reapproved = await request(leader, "PATCH", `${path}/approve`, { expectedVersion: changed.body.data.__v });
    assert.equal(reapproved.status, 200);
    assert.equal(reapproved.body.data.approvalHistory.length, 2);
    assert.equal(reapproved.body.data.approvalHistory[0].approverName, "Admin");
    assert.equal(reapproved.body.data.approvalHistory[1].approverName, "Leader");
    assert.equal((await request(admin, "PUT", path, pendingEdit)).status, 409);
    assert.equal((await request(leader, "DELETE", path, { expectedVersion: reapproved.body.data.__v })).status, 403);
    const raceVersion = reapproved.body.data.__v;
    const raceEdit = { ...edit, expectedVersion: raceVersion };
    const [editResult, deleteResult] = await Promise.all([
      request(leader, "PUT", path, raceEdit),
      request(admin, "DELETE", path, { expectedVersion: raceVersion }),
    ]);
    assert.equal([editResult.status, deleteResult.status].filter((status) => status === 200).length, 1);
    assert.ok([404, 409].includes(editResult.status === 200 ? deleteResult.status : editResult.status));
    const deleted = deleteResult.status === 200 ? deleteResult : await request(admin, "DELETE", path, { expectedVersion: editResult.body.data.__v });
    assert.equal(deleted.status, 200);
    assert.equal((await request(admin, "GET", path)).status, 404);
    const stored = await Quotation.findById(quotation._id).lean();
    assert.equal(stored.isDeleted, true);
    assert.equal(stored.approvalHistory.length, 2);
    await Lead.updateOne({ _id: lead._id }, { $set: { assignedSalesPerson: sales._id } });
    const second = await request(sales, "POST", "", { leadId: String(lead._id), items: [{ materialId: String(material._id), quantity: 1, measurementValues: { quantity: 1 } }] });
    assert.equal(second.status, 201);
    const secondQuotation = second.body.data;
    const secondPath = `/${secondQuotation._id}`;
    const [approvalRace, editRace] = await Promise.all([
      request(admin, "PATCH", `${secondPath}/approve`, { expectedVersion: secondQuotation.__v }),
      request(sales, "PUT", secondPath, { expectedVersion: secondQuotation.__v, items: [{ itemId: secondQuotation.items[0]._id, quantity: 2, estimatedRate: 20, measurementValues: { quantity: 2 } }] }),
    ]);
    assert.equal([approvalRace.status, editRace.status].filter((status) => status === 200).length, 1);
    assert.ok([403, 409].includes(approvalRace.status === 200 ? editRace.status : approvalRace.status));
  } finally {
    if (server?.listening) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await stopMongo();
  }
});
