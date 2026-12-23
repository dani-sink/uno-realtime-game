const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createServer } = require("../../server/createServer");
const { startServer } = require("../helpers/server");
const { connectClient } = require("../helpers/socket");
const http = require("node:http");

test("Successful client connection", async (t) => {
  const serverInstance = createServer();
  let clientSocket;

  t.after(async () => {
    clientSocket?.disconnect();
    await serverInstance.io.close();
  });

  const assignedPort = await startServer(serverInstance.server);

  clientSocket = await connectClient(assignedPort);

  assert.equal(clientSocket.connected, true);
  assert.equal(typeof clientSocket.id, "string");
  assert.notEqual(clientSocket.id, "");
});

test("Independent clients receive different socket IDs", async (t) => {
  const serverInstance = createServer();
  let clientOneSocket;
  let clientTwoSocket;

  t.after(async () => {
    clientOneSocket?.disconnect();
    clientTwoSocket?.disconnect();
    await serverInstance.io.close();
  });

  const assignedPort = await startServer(serverInstance.server);

  clientOneSocket = await connectClient(assignedPort);
  clientTwoSocket = await connectClient(assignedPort);

  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);

  assert.equal(typeof clientOneSocket.id, "string");
  assert.equal(typeof clientTwoSocket.id, "string");

  assert.notEqual(clientOneSocket.id, "");
  assert.notEqual(clientTwoSocket.id, "");

  assert.notEqual(clientOneSocket.id, clientTwoSocket.id);
});

test("Rejects when the server is unavailable", async (t) => {
  const serverInstance = createServer();
  let serverHasClosed = false;

  t.after(async () => {
    if (!serverHasClosed) {
      await serverInstance.io.close();
    }
  });

  const assignedPort = await startServer(serverInstance.server);
  await serverInstance.io.close();
  serverHasClosed = true;
  assert.equal(serverInstance.server.listening, false);

  const connectionPromise = connectClient(assignedPort);
  await assert.rejects(connectionPromise, (error) => {
    assert.ok(error instanceof Error);
    assert.doesNotMatch(error.message, /Connection timed out/);
    return true;
  });
});

test("Rejects when the connection times out", async (t) => {
  const server = http.createServer((req, res) => {
    // Intentionally leave the request unanswered
  });

  t.after(async () => {
    await new Promise((resolve, reject) => {
      server.close((error) => {
        if (error) reject(error);
        else resolve();
      });

      server.closeAllConnections();
    });
  });

  const assignedPort = await startServer(server);

  const timeout = 100;

  const connectionPromise = connectClient(assignedPort, timeout);

  await assert.rejects(connectionPromise, (error) => {
    assert.ok(error instanceof Error);
    const exactErrorMsg = `Connection timed out after ${timeout} ms`;
    assert.equal(error.message, exactErrorMsg);
    return true;
  });
});
