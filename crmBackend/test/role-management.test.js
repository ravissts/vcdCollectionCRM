const assert = require("node:assert/strict");
const { execFile } = require("node:child_process");
const { once } = require("node:events");
const { randomBytes } = require("node:crypto");
const { createServer } = require("node:http");
const { resolve } = require("node:path");
const { test } = require("node:test");
const { promisify } = require("node:util");
const mongoose = require("mongoose");
const { startIsolatedMongo } = require("./isolated-mongo");
const Role = require("../src/models/Role");
const User = require("../src/models/User");

test("Role API CRUD without deletion, JWT access, and role protections", { timeout: 35000 }, async (t) => {
  const stopMongo = await startIsolatedMongo();
  let server;
  try {
    process.env.JWT_SECRET = randomBytes(32).toString("hex");
    const { port, name } = mongoose.connection;
    await promisify(execFile)(process.execPath, ["src/seedRoles.js"], {
      cwd: resolve(__dirname, ".."),
      env: { ...process.env, MONGO_URI: `mongodb://127.0.0.1:${port}/${name}?directConnection=true` },
    });
    const roles = await Role.find().lean();
    const adminRole = roles.find(role => role.name === "Admin");
    const salesRole = roles.find(role => role.name === "Sales Executive");
    const password = "role-api-password";
    const [admin, sales] = await User.create([adminRole, salesRole].map((role, index) => ({
      name: role.name, role: role.name, roleId: role._id, email: `role-api-${index}@example.test`, password,
      isActive: true,
    })));
    const originalUsers = await User.collection.find().sort({ email: 1 }).toArray();
    const originalRoles = await Role.find().sort({ name: 1 }).lean();

    server = createServer(require("../src/app"));
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const base = `http://127.0.0.1:${server.address().port}/api`;

    async function request(method, path, expectedStatus, { token, body } = {}) {
      const result = await fetch(base + path, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(token && { Authorization: `Bearer ${token}` }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(5000),
      });
      const payload = await result.json();
      assert.equal(result.status, expectedStatus, `${method} ${path} ${JSON.stringify(payload)}`);
      assert.equal(payload.success, expectedStatus < 400);
      return payload;
    }

    async function signIn(user) {
      const response = await request("POST", "/auth/login", 200, {
        body: { email: user.email, role: user.role, password },
      });
      return response.token;
    }

    const adminToken = await signIn(admin);
    const salesToken = await signIn(sales);
    const adminRequest = (method, path, status, body) => request(method, path, status, { token: adminToken, body });

    const list = await adminRequest("GET", "/roles", 200);
    assert.equal(list.totalRoles, 3);
    assert.deepEqual(list.data.map(role => role.name), ["Admin", "Sales Executive", "Team Leader"]);
    const adminPath = `/roles/${adminRole._id}`;
    const { data: adminData } = await adminRequest("GET", adminPath, 200);
    assert.deepEqual(adminData, list.data[0]);
    assert.deepEqual(Object.keys(adminData).sort(), [
      "_id", "createdAt", "description", "isActive", "isSystem", "name", "permissions", "updatedAt",
    ]);
    assert.equal(adminData.permissions["users:manage"], true);
    await request("GET", "/roles", 200, { token: salesToken });
    await request("GET", adminPath, 200, { token: salesToken });

    const sample = { name: "  Design Reviewer  ", description: "Reviews designs", permissions: { "designs:review": true } };
    const { data: created } = await adminRequest("POST", "/roles", 201, sample);
    assert.equal(created.name, "Design Reviewer");
    assert.equal(created.isSystem, false);
    assert.equal(created.isActive, true);
    assert.ok(created.createdAt && created.updatedAt);
    assert.deepEqual(created.permissions, sample.permissions);
    const path = `/roles/${created._id}`;
    const permissions = { "designs:review": false, "designs:comment": true };
    const { data: edited } = await adminRequest("PUT", path, 200, { permissions });
    assert.deepEqual(edited.permissions, permissions);
    assert.equal(edited.name, created.name);
    assert.equal(edited.description, created.description);
    assert.equal(edited.createdAt, created.createdAt);
    const { data: renamed } = await adminRequest("PUT", path, 200, { name: "Design Coordinator" });
    assert.equal(renamed.name, "Design Coordinator");
    assert.deepEqual(renamed.permissions, permissions);
    await adminRequest("POST", "/roles", 409, { name: " Design Coordinator " });
    await adminRequest("PUT", path, 409, { name: " Sales Executive " });

    for (const [method, url, body] of [
      ["POST", "/roles", { name: "Blocked" }],
      ["PUT", path, { name: "Blocked" }],
      ["PATCH", `${path}/status`, { isActive: false }],
    ]) {
      await request(method, url, 401, { body });
      await request(method, url, 403, { token: salesToken, body });
    }
    await request("GET", "/roles", 401);
    await request("GET", path, 401);
    const rename = await adminRequest("PUT", adminPath, 400, { name: "Super Admin" });
    assert.match(rename.message, /system roles cannot be renamed/i);
    const deactivateAdmin = await adminRequest("PATCH", `${adminPath}/status`, 400, { isActive: false });
    assert.match(deactivateAdmin.message, /admin system role/i);
    const deactivateAssigned = await adminRequest("PATCH", `/roles/${salesRole._id}/status`, 400, { isActive: false });
    assert.match(deactivateAssigned.message, /users are assigned/i);
    const inactive = await adminRequest("PATCH", `${path}/status`, 200, { isActive: false });
    assert.equal(inactive.data.isActive, false);
    const active = await adminRequest("PATCH", `${path}/status`, 200, { isActive: true });
    assert.equal(active.data.isActive, true);
    assert.deepEqual(active.data.permissions, permissions);

    const missing = new mongoose.Types.ObjectId();
    for (const [id, status] of [["invalid-id", 400], [missing, 404]]) {
      await adminRequest("GET", `/roles/${id}`, status);
      await adminRequest("PUT", `/roles/${id}`, status, { description: "Description" });
      await adminRequest("PATCH", `/roles/${id}/status`, status, { isActive: false });
    }
    for (const permissions of [null, [], { "": true }, { " ": true }, { "a.b": true }, { $key: true },
      { ["__proto__"]: true }, { key: "true" }, { key: 1 }, { key: { nested: true } }]) {
      await adminRequest("POST", "/roles", 400, { name: "Bad Permissions", permissions });
      await adminRequest("PUT", path, 400, { permissions });
    }
    for (const input of [{ name: "" }, { description: null }, { isSystem: true }, { isActive: false }]) {
      await adminRequest("POST", "/roles", 400, { name: "Invalid", ...input });
      await adminRequest("PUT", path, 400, input);
    }
    await adminRequest("PATCH", `${path}/status`, 400, { isActive: "false" });
    await adminRequest("PATCH", `${path}/status`, 400, { isActive: false, name: "Ignored" });
    assert.equal(await Role.countDocuments(), 4);
    assert.deepEqual(await Role.find({ isSystem: true }).sort({ name: 1 }).lean(), originalRoles);
    assert.deepEqual(await User.collection.find().sort({ email: 1 }).toArray(), originalUsers);

    await t.test("legacy name and roleId each independently block deactivation", async () => {
      const [legacyRole, referencedRole] = await Role.create([{ name: "Legacy Role" }, { name: "Reference Only" }]);
      const { insertedId } = await User.collection.insertOne({ role: legacyRole.name });
      const referenceUser = await User.create({
        name: "Reference only", email: "reference-only@example.test", password,
        role: "Sales Executive", roleId: referencedRole._id,
      });
      for (const role of [legacyRole, referencedRole]) {
        const response = await adminRequest("PATCH", `/roles/${role.id}/status`, 400, { isActive: false });
        assert.match(response.message, /users are assigned/i);
        assert.equal((await Role.findById(role.id)).isActive, true);
      }
      assert.equal((await User.collection.findOne({ _id: insertedId })).roleId, undefined);
      assert.ok((await User.findById(referenceUser.id)).roleId.equals(referencedRole._id));
    });

    const teamRole = roles.find(role => role.name === "Team Leader");
    const teamStatus = `/roles/${teamRole._id}/status`;

    await t.test("a deactivation holding the role write prevents a concurrent reassignment", async (race) => {
      const statusWritten = Promise.withResolvers();
      const assignmentAttempted = Promise.withResolvers();
      const releaseStatus = Promise.withResolvers();
      const updateStatus = Role.findByIdAndUpdate;
      const assign = Role.findOneAndUpdate;
      race.mock.method(Role, "findByIdAndUpdate", async function (id, change, options) {
        const role = await updateStatus.call(this, id, change, options);
        statusWritten.resolve();
        await releaseStatus.promise;
        return role;
      });
      race.mock.method(Role, "findOneAndUpdate", function (filter, ...args) {
        if (filter.name === teamRole.name) assignmentAttempted.resolve();
        return assign.call(this, filter, ...args);
      });

      const deactivation = adminRequest("PATCH", teamStatus, 200, { isActive: false });
      let reassignment;
      try {
        await Promise.race([statusWritten.promise, deactivation.then(() => assert.fail("Deactivation finished before the overlap"))]);
        reassignment = adminRequest("PUT", `/users/${sales.id}`, 400, { role: teamRole.name });
        await Promise.race([assignmentAttempted.promise, reassignment.then(() => assert.fail("Assignment finished before the overlap"))]);
      } finally {
        releaseStatus.resolve();
        await Promise.all([deactivation, reassignment]);
      }

      assert.equal((await Role.findById(teamRole._id)).isActive, false);
      const unchanged = await User.findById(sales.id);
      assert.equal(unchanged.role, salesRole.name);
      assert.ok(unchanged.roleId.equals(salesRole._id));
    });

    await adminRequest("PATCH", teamStatus, 200, { isActive: true });
    await t.test("a create holding the role write prevents concurrent deactivation", async (race) => {
      const email = "concurrent-create@example.test";
      const assignmentLocked = Promise.withResolvers();
      const deactivationAttempted = Promise.withResolvers();
      const releaseAssignment = Promise.withResolvers();
      const create = User.create;
      const updateStatus = Role.findByIdAndUpdate;
      race.mock.method(User, "create", async function (users, ...args) {
        if (users[0]?.email === email) {
          assignmentLocked.resolve();
          await releaseAssignment.promise;
        }
        return create.call(this, users, ...args);
      });
      race.mock.method(Role, "findByIdAndUpdate", function (...args) {
        deactivationAttempted.resolve();
        return updateStatus.apply(this, args);
      });

      const creation = adminRequest("POST", "/users", 201, { name: "Concurrent create", email, password, role: teamRole.name });
      let deactivation;
      try {
        await Promise.race([assignmentLocked.promise, creation.then(() => assert.fail("Creation finished before the overlap"))]);
        deactivation = adminRequest("PATCH", teamStatus, 400, { isActive: false });
        await Promise.race([deactivationAttempted.promise, deactivation.then(() => assert.fail("Deactivation finished before the overlap"))]);
      } finally {
        releaseAssignment.resolve();
        await Promise.all([creation, deactivation]);
      }

      assert.equal((await Role.findById(teamRole._id)).isActive, true);
      const assigned = await User.findOne({ email });
      assert.equal(assigned.role, teamRole.name);
      assert.ok(assigned.roleId.equals(teamRole._id));
    });
  } finally {
    try {
      if (server?.listening) await new Promise(resolveClose => server.close(resolveClose));
    } finally {
      await stopMongo();
    }
  }
});
