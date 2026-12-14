const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createServer } = require("../../server/createServer");

test("Server factory returns independent instances", (t) => {
  const serverOne = createServer();

  t.after(async () => {
    await serverOne.io.close();
  });

  const serverTwo = createServer();

  t.after(async () => {
    await serverTwo.io.close();
  });

  assert.notEqual(serverOne.app, serverTwo.app);
  assert.notEqual(serverOne.server, serverTwo.server);
  assert.notEqual(serverOne.io, serverTwo.io);
  assert.equal(serverOne.server.listening, false);
  assert.equal(serverTwo.server.listening, false);
});

test("Independent servers listen on different ports", async (t) => {
  const serverOne = createServer();

  t.after(async () => {
    await serverOne.io.close();
  });

  const serverTwo = createServer();

  t.after(async () => {
    await serverTwo.io.close();
  });

  const serverOneHttpServer = serverOne.server;

  const assignedPortOne = await new Promise((resolve, reject) => {
    serverOneHttpServer.once("error", reject);

    serverOneHttpServer.listen(0, "127.0.0.1", () => {
      serverOneHttpServer.off("error", reject);
      resolve(serverOneHttpServer.address().port);
    });
  });

  const serverTwoHttpServer = serverTwo.server;

  const assignedPortTwo = await new Promise((resolve, reject) => {
    serverTwoHttpServer.once("error", reject);

    serverTwoHttpServer.listen(0, "127.0.0.1", () => {
      serverTwoHttpServer.off("error", reject);
      resolve(serverTwoHttpServer.address().port);
    });
  });

  assert.equal(serverOneHttpServer.listening, true);
  assert.equal(serverTwoHttpServer.listening, true);
  assert.ok(assignedPortOne > 0);
  assert.ok(assignedPortTwo > 0);
  assert.notEqual(assignedPortOne, assignedPortTwo);
});
