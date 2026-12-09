const assert = require("node:assert/strict");
const { execFile } = require("node:child_process");
const { once } = require("node:events");
const { randomBytes } = require("node:crypto");
const { createServer } = require("node:http");
const { resolve } = require("node:path");
const { test } = require("node:test");
const { promisify } = require("node:util");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { startIsolatedMongo } = require("./isolated-mongo");
const User = require("../src/models/User");
const Role = require("../src/models/Role");

test("role backfill and Sales Team writes preserve legacy authentication", { timeout: 35000 }, async () => {
  const stopMongo = await startIsolatedMongo();
  let server;
  try {
    const secret = randomBytes(32).toString("hex");
    process.env.JWT_SECRET = secret;
    const names = ["Admin", "Team Leader", "Sales Executive"];
    const password = "test-user-password";
    const roles = await Role.create(names.map(name => ({ name, isSystem: true })));
    const users = await User.create(names.map((role, index) => ({
      name: role, email: `role-test-${index}@example.test`, role, password,
      department: "Sales",
    })));
    const { insertedId: unmatchedId } = await User.collection.insertOne({
      name: "Legacy user", email: "unmatched@example.test", role: "Former Role", password: "fixture-hash",
    });
    const { port, name } = mongoose.connection;
    const runMigration = () => promisify(execFile)(process.execPath, ["src/migrateUserRoles.js"], {
      cwd: resolve(__dirname, ".."),
      env: { ...process.env, MONGO_URI: `mongodb://127.0.0.1:${port}/${name}?directConnection=true` },
    });

    const before = await User.collection.find().sort({ email: 1 }).toArray();
    assert.equal(before.length, users.length + 1);
    const first = await runMigration();
    assert.match(first.stdout, /Updated 3; unmatched 1/);
    assert.match(first.stdout, /"Former Role": 1/);
    const after = await User.collection.find().sort({ email: 1 }).toArray();
    assert.deepEqual(after.map(({ roleId, ...user }) => user), before);
    for (const [index, user] of users.entries()) {
      const migrated = after.find(record => record._id.equals(user._id));
      assert.ok(migrated.roleId.equals(roles[index]._id));
    }
    assert.equal(after.find(user => user._id.equals(unmatchedId)).roleId, undefined);
    assert.match((await runMigration()).stdout, /Updated 0; unmatched 1/);
    assert.deepEqual(await User.collection.find().sort({ email: 1 }).toArray(), after);
    assert.equal(await Role.countDocuments(), 3);

    server = createServer(require("../src/app"));
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const url = `http://127.0.0.1:${server.address().port}/api`;
    async function request(method, path, body, token) {
      const response = await fetch(url + path, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(token && { Authorization: `Bearer ${token}` }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(5000),
      });
      return { status: response.status, body: await response.json() };
    }

    let adminToken;
    for (const user of users) {
      const login = await request("POST", "/auth/login", { email: user.email, role: user.role, password });
      assert.equal(login.status, 200);
      assert.deepEqual(Object.keys(login.body.user).sort(), ["email", "id", "name", "role"]);
      const { iat, exp, ...claims } = jwt.verify(login.body.token, secret);
      assert.equal(exp - iat, 86400);
      assert.deepEqual(claims, { id: user.id, role: user.role });
      if (user.role === "Admin") adminToken = login.body.token;
    }

    const newUser = { name: "New user", email: "new-user@example.test", password, role: "Sales Executive" };
    const created = await request("POST", "/users", { ...newUser, roleId: roles[0].id }, adminToken);
    assert.equal(created.status, 201);
    assert.equal(created.body.data.role, "Sales Executive");
    assert.equal(created.body.data.roleId, roles[2].id);
    assert.equal(created.body.data.password, undefined);
    const id = created.body.data._id;
    const initialHash = (await User.findById(id).select("+password")).password;
    assert.notEqual(initialHash, password);

    const updated = await request("PUT", `/users/${id}`, { role: "Team Leader", roleId: roles[0].id }, adminToken);
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.role, "Team Leader");
    assert.equal(updated.body.data.roleId, roles[1].id);
    assert.equal(updated.body.data.password, undefined);
    assert.equal((await User.findById(id).select("+password")).password, initialHash);

    const ignoredReference = await request("PUT", `/users/${id}`, { department: "Operations", roleId: roles[0].id }, adminToken);
    assert.equal(ignoredReference.status, 200);
    assert.equal(ignoredReference.body.data.roleId, roles[1].id);

    await Role.updateOne({ name: "Sales Executive" }, { isActive: false });
    for (const role of ["Sales Executive", "Unknown role", { $ne: null }]) {
      const invalidCreate = await request("POST", "/users", { ...newUser, email: "invalid@example.test", role }, adminToken);
      assert.equal(invalidCreate.status, 400);
      assert.match(invalidCreate.body.message, /valid, active/);
      const invalidUpdate = await request("PUT", `/users/${id}`, { role }, adminToken);
      assert.equal(invalidUpdate.status, 400);
      assert.match(invalidUpdate.body.message, /valid, active/);
    }
    const stored = await User.findById(id);
    assert.equal(stored.role, "Team Leader");
    assert.ok(stored.roleId.equals(roles[1]._id));
    assert.equal((await request("POST", "/auth/login", {
      email: newUser.email, password, role: "Team Leader",
    })).status, 200);
  } finally {
    try {
      if (server?.listening) await new Promise((resolveClose, reject) =>
        server.close(error => error ? reject(error) : resolveClose())
      );
    } finally {
      await stopMongo();
    }
  }
});
