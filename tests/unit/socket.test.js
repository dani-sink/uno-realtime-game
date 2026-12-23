const { test } = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { waitForEvent, collectSocketEvents } = require("../helpers/socket");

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

test("Initializes empty collections for the requested events", (t) => {
  // Arrange
  const socket = new EventEmitter();

  const eventNames = ["room_update", "hand_update", "game_end"];

  // Act
  const events = collectSocketEvents(t, socket, eventNames);

  // Assert
  const expectedCollectionObj = {
    room_update: [],
    hand_update: [],
    game_end: [],
  };

  // Verify the complete collection object
  assert.deepEqual(events, expectedCollectionObj);

  // Verify independent arrays
  assert.notStrictEqual(events.room_update, events.hand_update);
  assert.notStrictEqual(events.hand_update, events.game_end);
  assert.notStrictEqual(events.room_update, events.game_end);

  // Verify listener registration
  eventNames.forEach((eventName) => {
    assert.equal(socket.listenerCount(eventName), 1);
  });

  assert.deepEqual(socket.eventNames(), eventNames);
});

test("Collects multiple event payloads in the correct order", (t) => {
  // Arrange
  const socket = new EventEmitter();

  const eventNames = ["room_update", "hand_update", "game_end"];

  const roomUpdateOne = {
    roomId: "room-1",
    currentTurn: "player-1",
  };

  const roomUpdateTwo = {
    roomId: "room-1",
    currentTurn: "player-2",
  };

  const handUpdateOne = {
    playerId: "player-1",
    playerHand: [
      { color: "blue", value: "2" },
      { color: "green", value: "7" },
      { color: "red", value: "5" },
      { color: "yellow", value: "4" },
      { color: "red", value: "1" },
      { color: "blue", value: "8" },
      { color: "green", value: "9" },
    ],
  };

  const handUpdateTwo = {
    playerId: "player-2",
    playerHand: [
      { color: "blue", value: "6" },
      { color: "green", value: "3" },
      { color: "yellow", value: "8" },
      { color: "red", value: "2" },
      { color: "blue", value: "9" },
      { color: "yellow", value: "5" },
      { color: "green", value: "4" },
    ],
  };

  const events = collectSocketEvents(t, socket, eventNames);

  // Act
  socket.emit("room_update", roomUpdateOne);
  socket.emit("hand_update", handUpdateOne);
  socket.emit("room_update", roomUpdateTwo);
  socket.emit("hand_update", handUpdateTwo);
  socket.emit("chat_message", {
    message: "Hello!",
  });

  // Assert
  const expectedCollectionObj = {
    room_update: [roomUpdateOne, roomUpdateTwo],
    hand_update: [handUpdateOne, handUpdateTwo],
    game_end: [],
  };

  // Verify the complete collection object
  assert.deepEqual(events, expectedCollectionObj);

  // Verify listener registration
  eventNames.forEach((eventName) => {
    assert.equal(socket.listenerCount(eventName), 1);
  });

  assert.deepEqual(socket.eventNames(), eventNames);
});

test("Maintains independent event collections across invocations", (t) => {
  // Arrange
  const socketOne = new EventEmitter();
  const socketTwo = new EventEmitter();

  const eventNames = ["room_update", "hand_update"];

  const eventsOne = collectSocketEvents(t, socketOne, eventNames);
  const eventsTwo = collectSocketEvents(t, socketTwo, eventNames);

  // Assert — Initial independence
  assert.deepEqual(eventsOne, eventsTwo);
  assert.notStrictEqual(eventsOne, eventsTwo);
  eventNames.forEach((eventName) => {
    assert.notStrictEqual(eventsOne[eventName], eventsTwo[eventName]);
  });

  // Act — Emit events on the first socket
  const roomUpdateOne = {
    roomId: "room-a",
    currentTurn: "player-1",
  };

  const handUpdateOne = {
    playerId: "player-1",
    cards: 7,
  };

  const expectedCollectionObjectOneFirstSocket = {
    room_update: [roomUpdateOne],
    hand_update: [handUpdateOne],
  };

  const expectedCollectionObjectTwoFirstSocket = {
    room_update: [],
    hand_update: [],
  };

  socketOne.emit("room_update", roomUpdateOne);
  socketOne.emit("hand_update", handUpdateOne);

  // Assert — Second collection remains unchanged
  assert.deepEqual(eventsOne, expectedCollectionObjectOneFirstSocket);
  assert.deepEqual(eventsTwo, expectedCollectionObjectTwoFirstSocket);

  // Act — Emit events on the second socket
  const roomUpdateTwo = {
    roomId: "room-b",
    currentTurn: "player-2",
  };

  const handUpdateTwo = {
    playerId: "player-2",
    cards: 7,
  };

  const expectedCollectionObjectOneSecondSocket = {
    room_update: [roomUpdateOne],
    hand_update: [handUpdateOne],
  };

  const expectedCollectionObjectTwoSecondSocket = {
    room_update: [roomUpdateTwo],
    hand_update: [handUpdateTwo],
  };

  socketTwo.emit("room_update", roomUpdateTwo);
  socketTwo.emit("hand_update", handUpdateTwo);

  // Assert — Both collections remain independent
  assert.deepEqual(eventsOne, expectedCollectionObjectOneSecondSocket);
  assert.deepEqual(eventsTwo, expectedCollectionObjectTwoSecondSocket);
});

test("Removes registered listeners without affecting unrelated listeners", () => {
  // Arrange
  const socket = new EventEmitter();

  const cleanupCallbacks = [];

  const mockTestContext = {
    after(callback) {
      cleanupCallbacks.push(callback);
    },
  };

  const unrelatedReceivedPayloads = [];

  const unrelatedListener = (payload) => {
    unrelatedReceivedPayloads.push(payload);
  };

  socket.on("room_update", unrelatedListener);

  const eventNames = ["room_update", "hand_update"];

  const events = collectSocketEvents(mockTestContext, socket, eventNames);

  // Assert — Initial listener registration
  assert.equal(socket.listenerCount("room_update"), 2);
  assert.equal(socket.listenerCount("hand_update"), 1);

  // Act — Emit events before cleanup
  const roomUpdateOne = {
    roomId: "room-1",
    currentTurn: "player-1",
  };

  const handUpdateOne = {
    playerId: "player-1",
    cards: 7,
  };

  socket.emit("room_update", roomUpdateOne);
  socket.emit("hand_update", handUpdateOne);

  // Assert — Initial event collection
  const expectedCollectionObj = {
    room_update: [roomUpdateOne],
    hand_update: [handUpdateOne],
  };

  const expectedUnrelatedReceivedPayloadsOne = [roomUpdateOne];

  assert.deepEqual(events, expectedCollectionObj);
  assert.deepEqual(
    unrelatedReceivedPayloads,
    expectedUnrelatedReceivedPayloadsOne,
  );

  // Act — Execute cleanup callbacks
  cleanupCallbacks.forEach((callback) => {
    callback();
  });

  // Assert — Listener removal
  assert.equal(socket.listenerCount("room_update"), 1);
  assert.equal(socket.listenerCount("hand_update"), 0);
  assert.strictEqual(socket.listeners("room_update")[0], unrelatedListener);

  // Act — Emit events after cleanup
  const roomUpdateTwo = {
    roomId: "room-1",
    currentTurn: "player-2",
  };

  const handUpdateTwo = {
    playerId: "player-2",
    cards: 7,
  };

  socket.emit("room_update", roomUpdateTwo);
  socket.emit("hand_update", handUpdateTwo);

  // Assert — Collection preservation
  const expectedUnrelatedReceivedPayloadsTwo = [roomUpdateOne, roomUpdateTwo];

  assert.deepEqual(events, expectedCollectionObj);
  assert.deepEqual(
    unrelatedReceivedPayloads,
    expectedUnrelatedReceivedPayloadsTwo,
  );
});
