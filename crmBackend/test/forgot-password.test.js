const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createServer } = require("node:http");
const { once } = require("node:events");
const User = require("../src/models/User");
const Notification = require("../src/models/Notification");
const { startIsolatedMongo } = require("./isolated-mongo");

test("forgot password notifies active admins once per member and returns a generic response", { timeout: 35000 }, async () => {
  const stop = await startIsolatedMongo();
  let server;
  try {
    await Promise.all([User.createIndexes(), Notification.createIndexes()]);
    const [admin1, admin2, inactive, member, leader] = await User.create([
      { name: "Admin One", email: "admin1@example.test", role: "Admin", isActive: true },
      { name: "Admin Two", email: "admin2@example.test", role: "Admin", isActive: true },
      { name: "Inactive Admin", email: "inactive@example.test", role: "Admin", isActive: false },
      { name: "Sales Member", email: "sales@example.test", role: "Sales Executive", isActive: true },
      { name: "Team Leader", email: "leader@example.test", role: "Team Leader", isActive: true },
    ].map(user => ({ ...user, password: "example-password" })));
    server = createServer(require("../src/app"));
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const url = `http://127.0.0.1:${server.address().port}/api/auth/forgot-password`;
    const request = async email => {
      const result = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      return { status: result.status, body: await result.json() };
    };
    const known = await request(" SALES@EXAMPLE.TEST ");
    assert.equal(known.status, 202);
    const unknown = await request("unknown@example.test");
    assert.deepEqual(unknown, known);
    await Promise.all([request(member.email), request(member.email)]);
    const notifications = await Notification.find({ recordId: member._id }).lean();
    assert.equal(notifications.length, 2);
    assert.deepEqual(new Set(notifications.map(item => String(item.recipient))), new Set([String(admin1._id), String(admin2._id)]));
    assert.ok(notifications.every(item => item.message.includes(member.name) && item.message.includes(member.email)));
    assert.ok(notifications.every(item => String(item.recipient) !== String(inactive._id)));
    assert.equal((await request(leader.email)).status, 202);
    assert.equal(await Notification.countDocuments({ recordId: leader._id }), 2);
    assert.equal((await request("invalid")).status, 400);
  } finally {
    if (server?.listening) await new Promise(resolve => server.close(resolve));
    await stop();
  }
});
