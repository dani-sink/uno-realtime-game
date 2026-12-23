const { test } = require("node:test");
const assert = require("node:assert/strict");

const {
  createDeterministicTestContext,
  joinRoom,
  startGame,
  performGameplayAction,
  createTestContext,
} = require("../helpers/fixtures");

const { waitForEvent, collectSocketEvents } = require("../helpers/socket");

const { arrangeDeck, alternateArrays } = require("../helpers/deck");

const { createDefaultGameData } = require("../helpers/game-data");

const {
  assertGameInitialization,
  assertActionRejected,
  assertInitialGameState,
  assertDrawCardRecovery,
} = require("../helpers/assertions");

test("Rejects a duplicate join to a waiting room without preventing game initialization", async (t) => {
  // Arrange
  const gameData = createDefaultGameData();

  // Initialize the game
  const { clients } = await createDeterministicTestContext(t, gameData);

  const [clientOneSocket, clientTwoSocket] = clients;
  const roomId = "room-1";

  const waitingRoom = await joinRoom(clientOneSocket, roomId);

  assert.equal(waitingRoom.roomId, roomId);
  assert.deepEqual(waitingRoom.playerList, [clientOneSocket.id]);
  assert.equal(waitingRoom.gameStatus, "waiting");
  assert.equal(waitingRoom.currentTurn, clientOneSocket.id);
  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);

  const monitoredEvents = [
    "room_update",
    "hand_update",
    "game_end",
    "action_error",
  ];

  const eventsOne = collectSocketEvents(t, clientOneSocket, monitoredEvents);

  const eventsTwo = collectSocketEvents(t, clientTwoSocket, monitoredEvents);

  await assertActionRejected({
    clientSocket: clientOneSocket,
    action: "join_room",
    payload: {
      roomId,
    },
    expectedMessage: "You are already a member of this room.",
  });

  const expectedError = {
    action: "join_room",
    message: "You are already a member of this room.",
  };

  const expectedEventsPlayerOne = {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [expectedError],
  };

  const expectedEventsPlayerTwo = {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [],
  };

  assert.deepEqual(eventsOne, expectedEventsPlayerOne);
  assert.deepEqual(eventsTwo, expectedEventsPlayerTwo);
  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);

  // Act — Second player joins
  const sharedResponseOne = waitForEvent(clientOneSocket, "room_update");
  const sharedResponseTwo = waitForEvent(clientTwoSocket, "room_update");
  const privateResponseOne = waitForEvent(clientOneSocket, "hand_update");
  const privateResponseTwo = waitForEvent(clientTwoSocket, "hand_update");

  clientTwoSocket.emit("join_room", {
    roomId,
  });

  const [roomOne, roomTwo, handOne, handTwo] = await Promise.all([
    sharedResponseOne,
    sharedResponseTwo,
    privateResponseOne,
    privateResponseTwo,
  ]);

  // Assert — Successful game initialization
  assertGameInitialization({
    gameData,
    roomId,
    updatedRoomOne: roomOne,
    updatedRoomTwo: roomTwo,
    updatedHandOne: handOne,
    updatedHandTwo: handTwo,
    clientOneSocket,
    clientTwoSocket,
  });

  // Assert — Complete event collections
  const expectedFinalEventsPlayerOne = {
    room_update: [roomOne],
    hand_update: [handOne],
    game_end: [],
    action_error: [expectedError],
  };

  const expectedFinalEventsPlayerTwo = {
    room_update: [roomTwo],
    hand_update: [handTwo],
    game_end: [],
    action_error: [],
  };

  assert.deepEqual(eventsOne, expectedFinalEventsPlayerOne);
  assert.deepEqual(eventsTwo, expectedFinalEventsPlayerTwo);

  // Verify client connections
  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);
});

test("Rejects duplicate joins to an active game without mutating game state", async (t) => {
  // Arrange
  const expectedDrawnCard = {
    color: "blue",
    value: "0",
  };

  const gameData = createDefaultGameData();

  const { clients } = await createDeterministicTestContext(t, gameData, [
    expectedDrawnCard,
  ]);

  const [clientOneSocket, clientTwoSocket] = clients;
  const roomId = "room-1";

  const { room, handOne, handTwo } = await startGame(
    clientOneSocket,
    clientTwoSocket,
    roomId,
  );

  // Initial state
  assertInitialGameState({
    gameData,
    room,
    handOne,
    handTwo,
    clientOneSocket,
    clientTwoSocket,
  });

  const monitoredEvents = [
    "room_update",
    "hand_update",
    "game_end",
    "action_error",
  ];

  const eventsOne = collectSocketEvents(t, clientOneSocket, monitoredEvents);

  const eventsTwo = collectSocketEvents(t, clientTwoSocket, monitoredEvents);

  for (const clientSocket of clients) {
    await assertActionRejected({
      clientSocket,
      action: "join_room",
      payload: {
        roomId,
      },
      expectedMessage: "You are already a member of this room.",
    });
  }

  const expectedError = {
    action: "join_room",
    message: "You are already a member of this room.",
  };

  const expectedEvents = {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [expectedError],
  };

  assert.deepEqual(eventsOne, expectedEvents);
  assert.deepEqual(eventsTwo, expectedEvents);

  const {
    actingRoom: updatedRoomOne,
    otherRoom: updatedRoomTwo,
    updatedHand,
  } = await performGameplayAction({
    actingSocket: clientOneSocket,
    otherSocket: clientTwoSocket,
    action: "draw_card",
    payload: {
      roomId,
    },
  });

  assertDrawCardRecovery({
    roomId,
    room,
    handOne,
    updatedRoomOne,
    updatedRoomTwo,
    updatedHand,
    clientOneSocket,
    clientTwoSocket,
    expectedHandOne: gameData.expectedHandOne,
    initialDiscardCard: gameData.initialDiscardCard,
    expectedDrawnCard,
  });

  // Assert — Complete event collections
  const expectedFinalEventsPlayerOne = {
    room_update: [updatedRoomOne],
    hand_update: [updatedHand],
    game_end: [],
    action_error: [expectedError],
  };

  const expectedFinalEventsPlayerTwo = {
    room_update: [updatedRoomTwo],
    hand_update: [],
    game_end: [],
    action_error: [expectedError],
  };

  assert.deepEqual(eventsOne, expectedFinalEventsPlayerOne);
  assert.deepEqual(eventsTwo, expectedFinalEventsPlayerTwo);

  // Verify client connections
  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);
});

test("Rejects a third player without mutating an active game", async (t) => {
  // Arrange
  const gameData = createDefaultGameData();

  const expectedDrawnCard = {
    color: "blue",
    value: "0",
  };

  const drawOrder = [
    ...alternateArrays(gameData.expectedHandOne, gameData.expectedHandTwo),
    gameData.initialDiscardCard,
    expectedDrawnCard,
  ];

  const { clients } = await createTestContext(t, 3, {
    shuffleInitialDeck: (deck) => arrangeDeck(deck, drawOrder),
  });

  const [clientOneSocket, clientTwoSocket, clientThreeSocket] = clients;
  const roomId = "room-1";

  const { room, handOne, handTwo } = await startGame(
    clientOneSocket,
    clientTwoSocket,
    roomId,
  );

  // Initial state
  assertInitialGameState({
    gameData,
    room,
    handOne,
    handTwo,
    clientOneSocket,
    clientTwoSocket,
  });

  const monitoredEvents = [
    "room_update",
    "hand_update",
    "game_end",
    "action_error",
  ];

  const eventsOne = collectSocketEvents(t, clientOneSocket, monitoredEvents);

  const eventsTwo = collectSocketEvents(t, clientTwoSocket, monitoredEvents);

  const eventsThree = collectSocketEvents(
    t,
    clientThreeSocket,
    monitoredEvents,
  );

  await assertActionRejected({
    clientSocket: clientThreeSocket,
    action: "join_room",
    payload: {
      roomId,
    },
    expectedMessage: `Room ${roomId} is full.`,
  });

  const expectedError = {
    action: "join_room",
    message: `Room ${roomId} is full.`,
  };

  const expectedEventsPlayerOne = {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [],
  };
  const expectedEventsPlayerTwo = {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [],
  };
  const expectedEventsPlayerThree = {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [expectedError],
  };

  assert.deepEqual(eventsOne, expectedEventsPlayerOne);
  assert.deepEqual(eventsTwo, expectedEventsPlayerTwo);
  assert.deepEqual(eventsThree, expectedEventsPlayerThree);

  // Verify client connections
  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);
  assert.equal(clientThreeSocket.connected, true);

  const {
    actingRoom: updatedRoomOne,
    otherRoom: updatedRoomTwo,
    updatedHand,
  } = await performGameplayAction({
    actingSocket: clientOneSocket,
    otherSocket: clientTwoSocket,
    action: "draw_card",
    payload: {
      roomId,
    },
  });

  assertDrawCardRecovery({
    roomId,
    room,
    handOne,
    updatedRoomOne,
    updatedRoomTwo,
    updatedHand,
    clientOneSocket,
    clientTwoSocket,
    expectedHandOne: gameData.expectedHandOne,
    initialDiscardCard: gameData.initialDiscardCard,
    expectedDrawnCard,
  });

  const expectedFinalEventsPlayerOne = {
    room_update: [updatedRoomOne],
    hand_update: [updatedHand],
    game_end: [],
    action_error: [],
  };
  const expectedFinalEventsPlayerTwo = {
    room_update: [updatedRoomTwo],
    hand_update: [],
    game_end: [],
    action_error: [],
  };
  const expectedFinalEventsPlayerThree = {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [expectedError],
  };

  assert.deepEqual(eventsOne, expectedFinalEventsPlayerOne);
  assert.deepEqual(eventsTwo, expectedFinalEventsPlayerTwo);
  assert.deepEqual(eventsThree, expectedFinalEventsPlayerThree);

  // Verify client connections
  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);
  assert.equal(clientThreeSocket.connected, true);
});

test("Rejects joining a finished room even when a player slot is available", async (t) => {
  // Arrange
  const gameData = createDefaultGameData();

  const drawOrder = [
    ...alternateArrays(gameData.expectedHandOne, gameData.expectedHandTwo),
    gameData.initialDiscardCard,
  ];

  const { clients } = await createTestContext(t, 3, {
    shuffleInitialDeck: (deck) => arrangeDeck(deck, drawOrder),
  });

  const [clientOneSocket, clientTwoSocket, clientThreeSocket] = clients;
  const roomId = "room-1";

  const { room, handOne, handTwo } = await startGame(
    clientOneSocket,
    clientTwoSocket,
    roomId,
  );

  // Initial state
  assertInitialGameState({
    gameData,
    room,
    handOne,
    handTwo,
    clientOneSocket,
    clientTwoSocket,
  });

  const roomResponse = waitForEvent(clientTwoSocket, "room_update");

  const gameEndResponse = waitForEvent(clientTwoSocket, "game_end");

  clientOneSocket.disconnect();

  const [finishedRoom, gameEnd] = await Promise.all([
    roomResponse,
    gameEndResponse,
  ]);

  assert.equal(finishedRoom.roomId, roomId);
  assert.deepEqual(finishedRoom.playerList, [clientTwoSocket.id]);
  assert.equal(finishedRoom.gameStatus, "finished");
  assert.equal(finishedRoom.currentTurn, null);
  assert.equal(finishedRoom.winner, clientTwoSocket.id);
  assert.deepEqual(finishedRoom.topDiscardCard, gameData.initialDiscardCard);
  assert.equal(
    finishedRoom.playerCardCounts[clientTwoSocket.id],
    gameData.expectedHandTwo.length,
  );
  assert.equal(clientOneSocket.connected, false);
  assert.equal(clientTwoSocket.connected, true);
  assert.equal(clientThreeSocket.connected, true);

  const expectedGameEnd = {
    roomId,
    winner: clientTwoSocket.id,
  };

  assert.deepEqual(gameEnd, expectedGameEnd);

  const monitoredEvents = [
    "room_update",
    "hand_update",
    "game_end",
    "action_error",
  ];

  const eventsTwo = collectSocketEvents(t, clientTwoSocket, monitoredEvents);

  const eventsThree = collectSocketEvents(
    t,
    clientThreeSocket,
    monitoredEvents,
  );

  await assertActionRejected({
    clientSocket: clientThreeSocket,
    action: "join_room",
    payload: {
      roomId,
    },
    expectedMessage: `Room ${roomId} is already finished.`,
  });

  const expectedError = {
    action: "join_room",
    message: `Room ${roomId} is already finished.`,
  };

  const expectedEventsPlayerTwo = {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [],
  };
  const expectedEventsPlayerThree = {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [expectedError],
  };

  assert.deepEqual(eventsTwo, expectedEventsPlayerTwo);
  assert.deepEqual(eventsThree, expectedEventsPlayerThree);
});

const invalidRoomIdTestCases = [
  {
    name: "missing room ID",
    payload: {},
  },
  {
    name: "null room ID",
    payload: { roomId: null },
  },
  {
    name: "empty room ID",
    payload: { roomId: "" },
  },
  {
    name: "whitespace-only room ID",
    payload: { roomId: "   " },
  },
  {
    name: "numeric room ID",
    payload: { roomId: 123 },
  },
  {
    name: "zero room ID",
    payload: { roomId: 0 },
  },
  {
    name: "boolean true room ID",
    payload: { roomId: true },
  },
  {
    name: "boolean false room ID",
    payload: { roomId: false },
  },
  {
    name: "object room ID",
    payload: { roomId: {} },
  },
  {
    name: "array room ID",
    payload: { roomId: [] },
  },
  {
    name: "null event payload",
    payload: null,
  },
  {
    name: "missing event payload",
    payload: undefined,
  },
];

for (const { name, payload } of invalidRoomIdTestCases) {
  test(`Rejects invalid join request (${name}) without disconnecting the client`, async (t) => {
    // Arrange
    const { clients } = await createTestContext(t, 1);
    const [clientSocket] = clients;

    const monitoredEvents = [
      "room_update",
      "hand_update",
      "game_end",
      "action_error",
    ];

    const events = collectSocketEvents(t, clientSocket, monitoredEvents);

    // Act — Attempt invalid join
    const rejectionResponse = waitForEvent(clientSocket, "action_error");

    if (payload === undefined) {
      clientSocket.emit("join_room");
    } else {
      clientSocket.emit("join_room", payload);
    }

    const actionError = await rejectionResponse;

    // Assert — Rejection and event isolation
    const expectedError = {
      action: "join_room",
      message: "Room ID is required.",
    };

    assert.deepEqual(actionError, expectedError);

    const expectedEvents = {
      room_update: [],
      hand_update: [],
      game_end: [],
      action_error: [expectedError],
    };

    assert.deepEqual(events, expectedEvents);
    assert.equal(clientSocket.connected, true);

    // Act — Join a valid room after rejection
    const roomId = "room-1";

    const waitingRoom = await joinRoom(clientSocket, roomId);

    // Assert — Successful recovery
    assert.equal(waitingRoom.roomId, roomId);
    assert.deepEqual(waitingRoom.playerList, [clientSocket.id]);
    assert.equal(waitingRoom.gameStatus, "waiting");
    assert.equal(waitingRoom.currentTurn, clientSocket.id);
    assert.equal(clientSocket.connected, true);

    const expectedFinalEvents = {
      room_update: [waitingRoom],
      hand_update: [],
      game_end: [],
      action_error: [expectedError],
    };

    assert.deepEqual(events, expectedFinalEvents);
  });
}
