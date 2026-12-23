const { test } = require("node:test");
const assert = require("node:assert/strict");

const {
  createDeterministicTestContext,
  startGame,
  performGameplayAction,
} = require("../helpers/fixtures");

const { waitForEvent, collectSocketEvents } = require("../helpers/socket");

const {
  assertInitialGameState,
  assertActionRejected,
  assertNumberCardRecovery,
  assertDrawCardRecovery,
} = require("../helpers/assertions");

const { createDefaultGameData } = require("../helpers/game-data");

async function assertGameplayRejectionAndRecovery(
  t,
  { action, payload, expectedMessage },
) {
  // Arrange
  const gameData = createDefaultGameData();

  const expectedDrawnCard = {
    color: "blue",
    value: "0",
  };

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

  // Act — Send an invalid gameplay request
  const rejectionResponse = waitForEvent(clientOneSocket, "action_error");

  if (payload === undefined) {
    clientOneSocket.emit(action);
  } else {
    clientOneSocket.emit(action, payload);
  }

  const actionError = await rejectionResponse;

  // Assert — Rejection and event isolation
  const expectedError = {
    action,
    message: expectedMessage,
  };

  assert.deepEqual(actionError, expectedError);

  assert.deepEqual(eventsOne, {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [expectedError],
  });

  assert.deepEqual(eventsTwo, {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [],
  });

  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);

  // Act — Recover with a valid gameplay action
  const {
    actingRoom: updatedRoomOne,
    otherRoom: updatedRoomTwo,
    updatedHand,
  } = await performGameplayAction({
    actingSocket: clientOneSocket,
    otherSocket: clientTwoSocket,
    action: "draw_card",
    payload: { roomId },
  });

  // Assert — Successful recovery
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

  assert.deepEqual(eventsOne, {
    room_update: [updatedRoomOne],
    hand_update: [updatedHand],
    game_end: [],
    action_error: [expectedError],
  });

  assert.deepEqual(eventsTwo, {
    room_update: [updatedRoomTwo],
    hand_update: [],
    game_end: [],
    action_error: [],
  });

  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);
}

const invalidGameplayRoomIdTestCases = [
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

const gameplayActions = ["play_card", "draw_card"];

for (const action of gameplayActions) {
  for (const { name, payload } of invalidGameplayRoomIdTestCases) {
    test(`Rejects invalid ${action} request (${name}) without mutating game state`, async (t) => {
      await assertGameplayRejectionAndRecovery(t, {
        action,
        payload,
        expectedMessage: "Room ID is required.",
      });
    });
  }
}

const invalidCardTestCases = [
  { name: "missing card", cardPlayed: undefined },
  { name: "null card", cardPlayed: null },
  { name: "string card", cardPlayed: "red-5" },
  { name: "numeric card", cardPlayed: 123 },
  { name: "boolean true card", cardPlayed: true },
  { name: "boolean false card", cardPlayed: false },
  { name: "array card", cardPlayed: [] },
  { name: "empty card object", cardPlayed: {} },
];

const invalidCardPropertyTestCases = [
  { name: "missing", value: undefined },
  { name: "null", value: null },
  { name: "empty", value: "" },
  { name: "whitespace-only", value: "   " },
  { name: "numeric", value: 123 },
  { name: "boolean", value: true },
  { name: "object", value: {} },
  { name: "array", value: [] },
];

for (const { name, value } of invalidCardPropertyTestCases) {
  invalidCardTestCases.push({
    name: `${name} color`,
    cardPlayed: {
      color: value,
      value: "5",
    },
  });

  invalidCardTestCases.push({
    name: `${name} value`,
    cardPlayed: {
      color: "red",
      value,
    },
  });
}

for (const { name, cardPlayed } of invalidCardTestCases) {
  test(`Rejects malformed play_card request (${name}) without mutating game state`, async (t) => {
    const roomId = "room-1";

    const payload =
      cardPlayed === undefined ? { roomId } : { roomId, cardPlayed };

    await assertGameplayRejectionAndRecovery(t, {
      action: "play_card",
      payload,
      expectedMessage: "Invalid card payload.",
    });
  });
}

test("Playing a card uses server-owned card data instead of client-provided metadata", async (t) => {
  // Arrange
  const gameData = createDefaultGameData();

  const validPlayCard = {
    color: "red",
    value: "5",
  };

  const submittedCard = {
    ...validPlayCard,
    originalColor: "wild",
    clientMetadata: "unexpected-property",
  };

  const { clients } = await createDeterministicTestContext(t, gameData);

  const [clientOneSocket, clientTwoSocket] = clients;
  const roomId = "room-1";

  const { room, handOne, handTwo } = await startGame(
    clientOneSocket,
    clientTwoSocket,
    roomId,
  );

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

  // Act — Play a legitimate card with unexpected metadata
  const {
    actingRoom: updatedRoomOne,
    otherRoom: updatedRoomTwo,
    updatedHand,
  } = await performGameplayAction({
    actingSocket: clientOneSocket,
    otherSocket: clientTwoSocket,
    action: "play_card",
    payload: {
      roomId,
      cardPlayed: submittedCard,
    },
  });

  // Assert — The server uses its authoritative card
  assertNumberCardRecovery({
    roomId,
    room,
    handOne,
    updatedRoomOne,
    updatedRoomTwo,
    updatedHand,
    clientOneSocket,
    clientTwoSocket,
    expectedHandOne: gameData.expectedHandOne,
    validPlayCard,
  });

  assert.deepEqual(updatedRoomOne.topDiscardCard, validPlayCard);
  assert.deepEqual(updatedRoomTwo.topDiscardCard, validPlayCard);

  // Assert — Correct event distribution
  assert.deepEqual(eventsOne, {
    room_update: [updatedRoomOne],
    hand_update: [updatedHand],
    game_end: [],
    action_error: [],
  });

  assert.deepEqual(eventsTwo, {
    room_update: [updatedRoomTwo],
    hand_update: [],
    game_end: [],
    action_error: [],
  });

  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);
});

test("Repeated malformed gameplay requests preserve game state and allow both players to continue", async (t) => {
  // Arrange
  const gameData = createDefaultGameData();

  const validPlayCard = {
    color: "red",
    value: "5",
  };

  const expectedDrawnCard = {
    color: "blue",
    value: "0",
  };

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

  const invalidRequests = [
    {
      action: "play_card",
      payload: null,
      expectedMessage: "Room ID is required.",
    },
    {
      action: "play_card",
      payload: {
        roomId,
        cardPlayed: { color: "red", value: 5 },
      },
      expectedMessage: "Invalid card payload.",
    },
    {
      action: "draw_card",
      payload: { roomId: 123 },
      expectedMessage: "Room ID is required.",
    },
  ];

  // Act — Send consecutive malformed requests
  for (const request of invalidRequests) {
    await assertActionRejected({
      clientSocket: clientOneSocket,
      ...request,
    });
  }

  const expectedErrors = invalidRequests.map(({ action, expectedMessage }) => ({
    action,
    message: expectedMessage,
  }));

  // Assert — Rejection and event isolation
  assert.deepEqual(eventsOne, {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: expectedErrors,
  });

  assert.deepEqual(eventsTwo, {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [],
  });

  // Act — Player 1 plays a valid card
  const {
    actingRoom: roomAfterPlayOne,
    otherRoom: roomAfterPlayTwo,
    updatedHand: handAfterPlay,
  } = await performGameplayAction({
    actingSocket: clientOneSocket,
    otherSocket: clientTwoSocket,
    action: "play_card",
    payload: {
      roomId,
      cardPlayed: validPlayCard,
    },
  });

  // Assert — Successful card play
  assertNumberCardRecovery({
    roomId,
    room,
    handOne,
    updatedRoomOne: roomAfterPlayOne,
    updatedRoomTwo: roomAfterPlayTwo,
    updatedHand: handAfterPlay,
    clientOneSocket,
    clientTwoSocket,
    expectedHandOne: gameData.expectedHandOne,
    validPlayCard,
  });

  // Act — Player 2 draws a card
  const {
    actingRoom: roomAfterDrawTwo,
    otherRoom: roomAfterDrawOne,
    updatedHand: handAfterDraw,
  } = await performGameplayAction({
    actingSocket: clientTwoSocket,
    otherSocket: clientOneSocket,
    action: "draw_card",
    payload: { roomId },
  });

  // Assert — Successful draw and continued gameplay
  assert.deepEqual(roomAfterDrawOne, roomAfterDrawTwo);
  assert.equal(roomAfterDrawTwo.roomId, roomId);
  assert.equal(roomAfterDrawTwo.gameStatus, "in_progress");
  assert.equal(roomAfterDrawTwo.currentTurn, clientOneSocket.id);

  assert.deepEqual(roomAfterDrawTwo.playerList, room.playerList);
  assert.deepEqual(roomAfterDrawTwo.topDiscardCard, validPlayCard);

  assert.equal(handAfterDraw.playerId, clientTwoSocket.id);
  assert.deepEqual(handAfterDraw.drawnCards, [expectedDrawnCard]);

  assert.deepEqual(handAfterDraw.playerHand, [
    ...handTwo.playerHand,
    expectedDrawnCard,
  ]);

  assert.deepEqual(roomAfterDrawTwo.playerCardCounts, {
    [clientOneSocket.id]: handAfterPlay.playerHand.length,
    [clientTwoSocket.id]: handAfterDraw.playerHand.length,
  });

  // Assert — Complete event collections
  assert.deepEqual(eventsOne, {
    room_update: [roomAfterPlayOne, roomAfterDrawOne],
    hand_update: [handAfterPlay],
    game_end: [],
    action_error: expectedErrors,
  });

  assert.deepEqual(eventsTwo, {
    room_update: [roomAfterPlayTwo, roomAfterDrawTwo],
    hand_update: [handAfterDraw],
    game_end: [],
    action_error: [],
  });

  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);
});
