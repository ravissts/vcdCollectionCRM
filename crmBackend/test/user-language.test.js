const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../src/models/User");
const Role = require("../src/models/Role");
const { localizeUserMessage } = require("../src/services/userMessageLocale");

test("user API localizes validation and Admin protection errors without changing authorization", async (t) => {
  const old = process.env.JWT_SECRET; process.env.JWT_SECRET = "user-language-test-secret";
  t.after(() => { if (old === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = old; });
  const admin = new mongoose.Types.ObjectId(), leader = new mongoose.Types.ObjectId(), target = new mongoose.Types.ObjectId();
  t.mock.method(User, "findOne", query => ({ select() { return this; }, lean: async () => ({ _id: query._id, role: String(query._id) === String(admin) ? "Admin" : "Team Leader" }) }));
  t.mock.method(Role, "findOne", () => ({ select() { return this; }, lean: async () => ({ permissions: { "users:manage": true } }) }));
  const path = require.resolve("../src/routes/userRoutes"); delete require.cache[path]; t.after(() => delete require.cache[path]);
  const app = express(); app.use(express.json()); app.use("/users", require(path));
  const server = await new Promise(resolve => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); }); t.after(() => new Promise(resolve => server.close(resolve)));
  const request = (id, language, method, suffix, body) => fetch(`http://127.0.0.1:${server.address().port}/users${suffix}`, { method, headers: { authorization: `Bearer ${jwt.sign({ id: String(id), role: "Admin" }, process.env.JWT_SECRET)}`, "accept-language": language, "content-type": "application/json" }, body: JSON.stringify(body) });
  for (const [language, expected] of [["en", "Only an Admin can assign the Admin role."], ["zh-CN", "只有管理员可以分配管理员角色。"]]) {
    const res = await request(leader, language, "PUT", `/${target}`, { role: "Admin" });
    assert.equal(res.status, 403); assert.equal((await res.json()).message, expected);
  }
  let res = await request(admin, "zh-CN", "POST", "", { name: "A", email: "bad", password: "12345678", role: "Sales Executive" });
  assert.equal(res.status, 400); assert.equal((await res.json()).message, "请输入有效的电子邮箱。");
  res = await request(admin, "en", "PUT", `/${admin}`, { isActive: false });
  assert.equal(res.status, 403); assert.equal((await res.json()).message, "You cannot deactivate your own account.");
  res = await request(admin, "zh-CN", "PUT", `/${admin}`, { isActive: false });
  assert.equal((await res.json()).message, "您不能停用自己的账户。");
  assert.equal(localizeUserMessage("Only an Admin can modify an Admin account.", "zh-CN,zh;q=0.9"), "只有管理员可以修改管理员账户。");
  assert.equal(localizeUserMessage("Only an Admin can modify an Admin account.", "en"), "Only an Admin can modify an Admin account.");
  assert.equal(localizeUserMessage("unknown", "en"), "unknown");
});
