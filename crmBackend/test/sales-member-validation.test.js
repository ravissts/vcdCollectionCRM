const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { startIsolatedMongo } = require("./isolated-mongo");
const User = require("../src/models/User");
const Role = require("../src/models/Role");
const { createUser, updateUser } = require("../src/controllers/userController");

const response = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });

test("team member create and edit enforce unique contacts and safely update passwords", { timeout: 35000 }, async () => {
  const stop = await startIsolatedMongo();
  try {
    await User.createIndexes();
    await Role.create({ name: "Sales Executive", isActive: true });
    const actor = new mongoose.Types.ObjectId();
    const create = async (body) => { const res = response(); await createUser({ user: { id: actor, role: "Admin" }, body }, res); return res; };
    const update = async (id, body) => { const res = response(); await updateUser({ user: { id: actor, role: "Admin" }, params: { id: String(id) }, body }, res); return res; };
    const member = { name: "Member", email: "member@example.com", mobile: "9876543210", password: "originalPassword", role: "Sales Executive" };
    for (const mobile of ["123456789", "123456789012", "98765-43210", "abcdefghij"]) {
      assert.equal((await create({ ...member, mobile })).code, 400);
    }
    for (const email of ["bad", "bad@domain", "bad..name@example.com", "bad@-example.com"]) {
      assert.equal((await create({ ...member, email })).code, 400);
    }
    const first = await create(member);
    assert.equal(first.code, 201, JSON.stringify(first.body));
    const id = first.body.data._id;
    assert.equal(first.body.data.password, undefined);
    const duplicateEmail = await create({ ...member, email: " MEMBER@EXAMPLE.COM ", mobile: "11111111111" });
    assert.equal(duplicateEmail.code, 409); assert.match(duplicateEmail.body.message, /email.*exists/i);
    const duplicateMobile = await create({ ...member, email: "second@example.com", mobile: "9876543210" });
    assert.equal(duplicateMobile.code, 409); assert.match(duplicateMobile.body.message, /mobile.*exists/i);
    const second = await create({ ...member, email: "second@example.com", mobile: "11111111111" });
    assert.equal(second.code, 201);
    const other = second.body.data._id;
    await User.collection.updateOne({ _id: id }, { $set: { mobile: "(98765) 43210" } });
    const legacyMobile = await create({ ...member, email: "legacy-check@example.com", mobile: "9876543210" });
    assert.equal(legacyMobile.code, 409);
    assert.equal((await update(id, { email: "other@example.com", mobile: "11111111111" })).code, 409);
    assert.equal((await update(id, { email: "SECOND@example.com" })).code, 409);
    assert.equal((await update(id, { email: "member@example.com", mobile: "9876543210", password: "" })).code, 200);
    let stored = await User.findById(id).select("+password");
    assert.equal(await stored.comparePassword("originalPassword"), true);
    assert.equal((await update(id, { password: "  " })).code, 200);
    assert.equal((await update(id, { password: "short" })).code, 400);
    assert.equal((await update(id, { password: "replacementPassword" })).code, 200);
    stored = await User.findById(id).select("+password");
    assert.notEqual(stored.password, "replacementPassword");
    assert.equal(await stored.comparePassword("replacementPassword"), true);
    assert.equal(await stored.comparePassword("originalPassword"), false);
    assert.equal((await update(id, { mobile: "123" })).code, 400);
    assert.equal((await update(id, { email: "invalid" })).code, 400);
    const emailClaims = await Promise.all([
      update(id, { email: "shared@example.com" }),
      update(other, { email: "SHARED@example.com" }),
    ]);
    assert.deepEqual(emailClaims.map((result) => result.code).sort(), [200, 409]);
    const claims = await Promise.all([
      update(id, { mobile: "2222222222" }),
      update(other, { mobile: "2222222222" }),
    ]);
    assert.deepEqual(claims.map((result) => result.code).sort(), [200, 409]);
  } finally { await stop(); }
});
