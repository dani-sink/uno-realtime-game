const { test } = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { waitForEvent } = require("../helpers/socket");

test("Resolves with the received event payload", async () => {
  const socket = new EventEmitter();
  const payload = { roomId: "room-1" };

  const response = waitForEvent(socket, "room_update");

  socket.emit("room_update", payload);

  const room = await response;

  assert.deepEqual(room, payload);
});

test("Rejects when the event does not arrive", async () => {
  const socket = new EventEmitter();

  const response = waitForEvent(socket, "room_update", 50);

  await assert.rejects(response, /event never arrived/);
});

test("Removes the event listener after a timeout", async () => {
  const socket = new EventEmitter();

  const response = waitForEvent(socket, "room_update", 50);

  assert.equal(socket.listenerCount("room_update"), 1);

  await assert.rejects(response, /event never arrived/);

  assert.equal(socket.listenerCount("room_update"), 0);
});
