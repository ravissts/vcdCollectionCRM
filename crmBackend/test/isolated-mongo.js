const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { mkdtemp, rm } = require("node:fs/promises");
const { createServer } = require("node:net");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { randomUUID } = require("node:crypto");
const { setTimeout: delay } = require("node:timers/promises");
const mongoose = require("mongoose");

async function freePort() {
  const socket = createServer();
  const listening = once(socket, "listening");
  socket.listen(0, "127.0.0.1");
  await listening;
  const { port } = socket.address();
  await new Promise((resolve, reject) => {
    socket.close((error) => error ? reject(error) : resolve());
  });
  return port;
}

async function startIsolatedMongo() {
  const port = await freePort();
  const directory = await mkdtemp(join(tmpdir(), "crm-lead-activity-"));
  const child = spawn(process.env.TEST_MONGOD_BIN || "mongod", [
    "--bind_ip", "127.0.0.1",
    "--port", String(port),
    "--replSet", "lead-activity-test",
    "--dbpath", directory,
    "--logpath", join(directory, "mongod.log"),
  ], { stdio: "ignore", windowsHide: true });
  const closed = new Promise((resolve) => child.once("close", resolve));
  let startupError;
  child.on("error", (error) => { startupError = error; });

  async function stop() {
    try {
      await mongoose.disconnect();
    } finally {
      child.kill();
      await closed;
      await rm(directory, { recursive: true, force: true, maxRetries: 5 });
    }
  }

  try {
    const address = `mongodb://127.0.0.1:${port}/crm_test_${randomUUID()}?directConnection=true`;
    const deadline = Date.now() + 20000;
    while (true) {
      if (startupError) {
        throw new Error("Cannot start mongod. Set TEST_MONGOD_BIN to its executable path.", {
          cause: startupError,
        });
      }
      if (child.exitCode !== null) {
        throw new Error(`Isolated mongod exited with code ${child.exitCode}`);
      }
      try {
        await mongoose.connect(address, {
          autoCreate: false,
          autoIndex: false,
          serverSelectionTimeoutMS: 500,
          maxPoolSize: 5,
        });
        break;
      } catch (error) {
        if (Date.now() >= deadline) throw error;
        await delay(100);
      }
    }
    const status = await mongoose.connection.db.admin().serverStatus();
    if (Number(status.pid) !== child.pid) {
      throw new Error("MongoDB connection did not reach the test-owned process");
    }
    const admin = mongoose.connection.db.admin();
    await admin.command({
      replSetInitiate: {
        _id: "lead-activity-test",
        members: [{ _id: 0, host: `127.0.0.1:${port}` }],
      },
    });
    while (!(await admin.command({ hello: 1 })).isWritablePrimary) {
      if (Date.now() >= deadline) throw new Error("Isolated replica set did not elect a primary");
      await delay(100);
    }
    return stop;
  } catch (error) {
    await stop();
    throw error;
  }
}

module.exports = { startIsolatedMongo };
