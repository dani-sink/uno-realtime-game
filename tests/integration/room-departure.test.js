const { test } = require("node:test");
const assert = require("node:assert/strict");

const {
  createTestContext,
  createDeterministicTestContext,
  performGameplayAction,
  joinRoom,
  startGame,
} = require("../helpers/fixtures");

const { waitForEvent, collectSocketEvents } = require("../helpers/socket");

const { arrangeDeck, alternateArrays } = require("../helpers/deck");

const {
  completeNumberCardGame,
  disconnectAndWait,
} = require("../helpers/game-lifecycle");

const { createDefaultGameData } = require("../helpers/game-data");

const {
  assertActionRejected,
  assertInitialGameState,
  assertDrawCardRecovery,
} = require("../helpers/assertions");

test("Leaving a waiting room deletes the empty room without disconnecting the player", async (t) => {
  const { clients } = await createTestContext(t);

  const [clientOneSocket, clientTwoSocket] = clients;
  const roomIdA = "room-a";
  const roomIdB = "room-b";

  const waitingRoomAOne = await joinRoom(clientOneSocket, roomIdA);

  assert.equal(waitingRoomAOne.roomId, roomIdA);
  assert.equal(waitingRoomAOne.gameStatus, "waiting");
  assert.deepEqual(waitingRoomAOne.playerList, [clientOneSocket.id]);
  assert.equal(waitingRoomAOne.currentTurn, clientOneSocket.id);

  const monitoredEvents = [
    "room_update",
    "hand_update",
    "game_end",
    "action_error",
    "room_left",
  ];

  const eventsOne = collectSocketEvents(t, clientOneSocket, monitoredEvents);

  const eventsTwo = collectSocketEvents(t, clientTwoSocket, monitoredEvents);

  const leaveResponse = waitForEvent(clientOneSocket, "room_left");

  clientOneSocket.emit("leave_room", {
    roomId: roomIdA,
  });

  const roomLeft = await leaveResponse;

  assert.deepEqual(roomLeft, {
    roomId: roomIdA,
  });

  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);

  await assertActionRejected({
    clientSocket: clientTwoSocket,
    action: "draw_card",
    payload: {
      roomId: roomIdA,
    },
    expectedMessage: "Room not found.",
  });

  const waitingRoomATwo = await joinRoom(clientTwoSocket, roomIdA);

  assert.equal(waitingRoomATwo.roomId, roomIdA);
  assert.equal(waitingRoomATwo.gameStatus, "waiting");
  assert.deepEqual(waitingRoomATwo.playerList, [clientTwoSocket.id]);
  assert.equal(waitingRoomATwo.currentTurn, clientTwoSocket.id);

  const waitingRoomBOne = await joinRoom(clientOneSocket, roomIdB);

  assert.equal(waitingRoomBOne.roomId, roomIdB);
  assert.equal(waitingRoomBOne.gameStatus, "waiting");
  assert.deepEqual(waitingRoomBOne.playerList, [clientOneSocket.id]);
  assert.equal(waitingRoomBOne.currentTurn, clientOneSocket.id);

  const expectedRoomLeftA = { roomId: roomIdA };

  const expectedDrawError = {
    action: "draw_card",
    message: "Room not found.",
  };

  const expectedEventsPlayerOne = {
    room_update: [waitingRoomBOne],
    hand_update: [],
    game_end: [],
    action_error: [],
    room_left: [expectedRoomLeftA],
  };

  const expectedEventsPlayerTwo = {
    room_update: [waitingRoomATwo],
    hand_update: [],
    game_end: [],
    action_error: [expectedDrawError],
    room_left: [],
  };

  assert.deepEqual(eventsOne, expectedEventsPlayerOne);
  assert.deepEqual(eventsTwo, expectedEventsPlayerTwo);
  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);
});

const activeDepartureTestCases = [
  {
    name: "Voluntarily leaving as the current player declares the remaining player the winner",
    leavingPlayerIndex: 0,
  },
  {
    name: "Voluntarily leaving as the non-current player declares the remaining player the winner",
    leavingPlayerIndex: 1,
  },
];

for (const { name, leavingPlayerIndex } of activeDepartureTestCases) {
  test(name, async (t) => {
    // Arrange
    const gameData = createDefaultGameData();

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

    const remainingPlayerIndex = 1 - leavingPlayerIndex;

    const leavingSocket = clients[leavingPlayerIndex];
    const remainingSocket = clients[remainingPlayerIndex];

    const initialHands = [handOne, handTwo];
    const remainingHand = initialHands[remainingPlayerIndex];

    const monitoredEvents = [
      "room_update",
      "hand_update",
      "game_end",
      "action_error",
      "room_left",
    ];

    const leavingEvents = collectSocketEvents(
      t,
      leavingSocket,
      monitoredEvents,
    );

    const remainingEvents = collectSocketEvents(
      t,
      remainingSocket,
      monitoredEvents,
    );

    // Act — Voluntarily leave the active game
    const leaveResponse = waitForEvent(leavingSocket, "room_left");

    const roomResponse = waitForEvent(remainingSocket, "room_update");

    const gameEndResponse = waitForEvent(remainingSocket, "game_end");

    leavingSocket.emit("leave_room", {
      roomId,
    });

    const [roomLeft, finishedRoom, gameEnd] = await Promise.all([
      leaveResponse,
      roomResponse,
      gameEndResponse,
    ]);

    // Assert

    // Departing player
    assert.deepEqual(roomLeft, { roomId });

    // Remaining player
    assert.deepEqual(finishedRoom, {
      roomId,
      playerList: [remainingSocket.id],
      gameStatus: "finished",
      currentTurn: null,
      topDiscardCard: gameData.initialDiscardCard,
      playerCardCounts: {
        [remainingSocket.id]: remainingHand.playerHand.length,
      },
      winner: remainingSocket.id,
    });

    // Game completion event
    assert.deepEqual(gameEnd, {
      roomId,
      winner: remainingSocket.id,
    });

    // Connection preservation
    assert.equal(leavingSocket.connected, true);
    assert.equal(remainingSocket.connected, true);

    await assertActionRejected({
      clientSocket: leavingSocket,
      action: "draw_card",
      payload: { roomId },
      expectedMessage: "You are not a member of this room.",
    });

    await assertActionRejected({
      clientSocket: remainingSocket,
      action: "draw_card",
      payload: { roomId },
      expectedMessage: "Game is not active.",
    });

    assert.deepEqual(leavingEvents, {
      room_update: [],
      hand_update: [],
      game_end: [],
      action_error: [
        {
          action: "draw_card",
          message: "You are not a member of this room.",
        },
      ],
      room_left: [{ roomId }],
    });

    assert.deepEqual(remainingEvents, {
      room_update: [finishedRoom],
      hand_update: [],
      game_end: [gameEnd],
      action_error: [
        {
          action: "draw_card",
          message: "Game is not active.",
        },
      ],
      room_left: [],
    });

    assert.equal(leavingSocket.connected, true);
    assert.equal(remainingSocket.connected, true);
  });
}

const finishedDepartureTestCases = [
  {
    name: "Voluntarily leaving as the winner after game completion preserves the game result",
    leavingPlayerIndex: 0,
  },
  {
    name: "Voluntarily leaving as the loser after game completion preserves the game result",
    leavingPlayerIndex: 1,
  },
];

for (const { name, leavingPlayerIndex } of finishedDepartureTestCases) {
  test(name, async (t) => {
    const {
      clientOneSocket,
      clientTwoSocket,
      roomId,
      finalRoomOne,
      finalRoomTwo,
      finalCard,
      gameEndOne,
      gameEndTwo,
    } = await completeNumberCardGame(t);

    assert.deepEqual(finalRoomOne, finalRoomTwo);
    assert.equal(finalRoomOne.roomId, roomId);
    assert.equal(finalRoomOne.gameStatus, "finished");
    assert.equal(finalRoomOne.currentTurn, null);
    assert.equal(finalRoomOne.winner, clientOneSocket.id);
    assert.deepEqual(finalRoomOne.topDiscardCard, finalCard);

    assert.deepEqual(gameEndOne, gameEndTwo);
    assert.deepEqual(gameEndOne, {
      roomId,
      winner: clientOneSocket.id,
    });

    const clients = [clientOneSocket, clientTwoSocket];

    const remainingPlayerIndex = 1 - leavingPlayerIndex;

    const leavingSocket = clients[leavingPlayerIndex];
    const remainingSocket = clients[remainingPlayerIndex];

    const remainingPlayerCardCount =
      finalRoomOne.playerCardCounts[remainingSocket.id];

    const originalWinner = finalRoomOne.winner;

    const monitoredEvents = [
      "room_update",
      "hand_update",
      "game_end",
      "action_error",
      "room_left",
    ];

    const leavingEvents = collectSocketEvents(
      t,
      leavingSocket,
      monitoredEvents,
    );

    const remainingEvents = collectSocketEvents(
      t,
      remainingSocket,
      monitoredEvents,
    );

    const leaveResponse = waitForEvent(leavingSocket, "room_left");

    const roomResponse = waitForEvent(remainingSocket, "room_update");

    leavingSocket.emit("leave_room", {
      roomId,
    });

    const [roomLeft, updatedRoom] = await Promise.all([
      leaveResponse,
      roomResponse,
    ]);

    assert.deepEqual(roomLeft, { roomId });

    assert.deepEqual(updatedRoom, {
      roomId,
      playerList: [remainingSocket.id],
      gameStatus: "finished",
      currentTurn: null,
      topDiscardCard: finalCard,
      playerCardCounts: {
        [remainingSocket.id]: remainingPlayerCardCount,
      },
      winner: originalWinner,
    });

    await assertActionRejected({
      clientSocket: leavingSocket,
      action: "draw_card",
      payload: { roomId },
      expectedMessage: "You are not a member of this room.",
    });

    await assertActionRejected({
      clientSocket: remainingSocket,
      action: "draw_card",
      payload: { roomId },
      expectedMessage: "Game is not active.",
    });

    assert.deepEqual(leavingEvents, {
      room_update: [],
      hand_update: [],
      game_end: [],
      action_error: [
        {
          action: "draw_card",
          message: "You are not a member of this room.",
        },
      ],
      room_left: [{ roomId }],
    });

    assert.deepEqual(remainingEvents, {
      room_update: [updatedRoom],
      hand_update: [],
      game_end: [],
      action_error: [
        {
          action: "draw_card",
          message: "Game is not active.",
        },
      ],
      room_left: [],
    });

    assert.equal(leavingSocket.connected, true);
    assert.equal(remainingSocket.connected, true);
  });
}

test("A finished room can be deleted and recreated through voluntary departures without reconnecting", async (t) => {
  const {
    gameData,
    clientOneSocket,
    clientTwoSocket,
    roomId,
    finalRoomOne,
    finalRoomTwo,
    finalCard,
  } = await completeNumberCardGame(t);

  assert.deepEqual(finalRoomOne, finalRoomTwo);
  assert.equal(finalRoomOne.roomId, roomId);
  assert.equal(finalRoomOne.gameStatus, "finished");
  assert.equal(finalRoomOne.currentTurn, null);
  assert.equal(finalRoomOne.winner, clientOneSocket.id);
  assert.deepEqual(finalRoomOne.topDiscardCard, finalCard);

  const originalPlayerOneId = clientOneSocket.id;
  const originalPlayerTwoId = clientTwoSocket.id;

  const monitoredEvents = [
    "room_update",
    "hand_update",
    "game_end",
    "action_error",
    "room_left",
  ];

  const eventsOne = collectSocketEvents(t, clientOneSocket, monitoredEvents);

  const eventsTwo = collectSocketEvents(t, clientTwoSocket, monitoredEvents);

  const leaveResponseOne = waitForEvent(clientOneSocket, "room_left");

  const roomResponseTwo = waitForEvent(clientTwoSocket, "room_update");

  clientOneSocket.emit("leave_room", { roomId });

  const [roomLeftOne, updatedRoom] = await Promise.all([
    leaveResponseOne,
    roomResponseTwo,
  ]);

  assert.deepEqual(roomLeftOne, { roomId });

  assert.deepEqual(updatedRoom, {
    roomId,
    playerList: [clientTwoSocket.id],
    gameStatus: "finished",
    currentTurn: null,
    topDiscardCard: finalCard,
    playerCardCounts: {
      [clientTwoSocket.id]: finalRoomOne.playerCardCounts[clientTwoSocket.id],
    },
    winner: originalPlayerOneId,
  });

  const leaveResponseTwo = waitForEvent(clientTwoSocket, "room_left");

  clientTwoSocket.emit("leave_room", { roomId });

  const roomLeftTwo = await leaveResponseTwo;

  assert.deepEqual(roomLeftTwo, { roomId });

  await assertActionRejected({
    clientSocket: clientOneSocket,
    action: "draw_card",
    payload: { roomId },
    expectedMessage: "Room not found.",
  });

  const {
    room: recreatedRoom,
    handOne: recreatedHandOne,
    handTwo: recreatedHandTwo,
  } = await startGame(clientOneSocket, clientTwoSocket, roomId);

  assertInitialGameState({
    gameData,
    room: recreatedRoom,
    handOne: recreatedHandOne,
    handTwo: recreatedHandTwo,
    clientOneSocket,
    clientTwoSocket,
  });

  assert.equal(recreatedRoom.winner, undefined);

  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);

  assert.equal(clientOneSocket.id, originalPlayerOneId);
  assert.equal(clientTwoSocket.id, originalPlayerTwoId);

  const expectedWaitingRoom = {
    roomId,
    playerList: [clientOneSocket.id],
    gameStatus: "waiting",
    currentTurn: clientOneSocket.id,
  };

  const expectedEventsPlayerOne = {
    room_update: [expectedWaitingRoom, recreatedRoom],
    hand_update: [recreatedHandOne],
    game_end: [],
    action_error: [
      {
        action: "draw_card",
        message: "Room not found.",
      },
    ],
    room_left: [roomLeftOne],
  };

  const expectedEventsPlayerTwo = {
    room_update: [updatedRoom, recreatedRoom],
    hand_update: [recreatedHandTwo],
    game_end: [],
    action_error: [],
    room_left: [roomLeftTwo],
  };

  assert.deepEqual(eventsOne, expectedEventsPlayerOne);
  assert.deepEqual(eventsTwo, expectedEventsPlayerTwo);
});

test("Disconnecting after voluntarily leaving a game does not produce duplicate departure events", async (t) => {
  const gameData = createDefaultGameData();

  const { serverInstance, clients } = await createDeterministicTestContext(
    t,
    gameData,
  );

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
    "room_left",
  ];

  const eventsOne = collectSocketEvents(t, clientOneSocket, monitoredEvents);

  const eventsTwo = collectSocketEvents(t, clientTwoSocket, monitoredEvents);

  const leaveResponse = waitForEvent(clientOneSocket, "room_left");

  const roomResponse = waitForEvent(clientTwoSocket, "room_update");

  const gameEndResponse = waitForEvent(clientTwoSocket, "game_end");

  clientOneSocket.emit("leave_room", { roomId });

  const [roomLeft, finishedRoom, gameEnd] = await Promise.all([
    leaveResponse,
    roomResponse,
    gameEndResponse,
  ]);

  assert.deepEqual(roomLeft, { roomId });

  assert.deepEqual(finishedRoom, {
    roomId,
    playerList: [clientTwoSocket.id],
    gameStatus: "finished",
    currentTurn: null,
    topDiscardCard: gameData.initialDiscardCard,
    playerCardCounts: {
      [clientTwoSocket.id]: handTwo.playerHand.length,
    },
    winner: clientTwoSocket.id,
  });

  assert.deepEqual(gameEnd, {
    roomId,
    winner: clientTwoSocket.id,
  });

  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);

  await disconnectAndWait(serverInstance, clientOneSocket);

  assert.equal(clientOneSocket.connected, false);
  assert.equal(clientTwoSocket.connected, true);

  await assertActionRejected({
    clientSocket: clientTwoSocket,
    action: "draw_card",
    payload: { roomId },
    expectedMessage: "Game is not active.",
  });

  const expectedEventsPlayerOne = {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [],
    room_left: [roomLeft],
  };

  const expectedEventsPlayerTwo = {
    room_update: [finishedRoom],
    hand_update: [],
    game_end: [gameEnd],
    action_error: [
      {
        action: "draw_card",
        message: "Game is not active.",
      },
    ],
    room_left: [],
  };

  assert.deepEqual(eventsOne, expectedEventsPlayerOne);
  assert.deepEqual(eventsTwo, expectedEventsPlayerTwo);

  assert.equal(clientOneSocket.connected, false);
  assert.equal(clientTwoSocket.connected, true);
});

const invalidDepartureTestCases = [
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

for (const { name, payload } of invalidDepartureTestCases) {
  test(`Rejects invalid departure request (${name}) without mutating membership`, async (t) => {
    // Arrange
    const { clients } = await createTestContext(t, 1);
    const [clientSocket] = clients;

    const roomId = "room-1";

    const waitingRoom = await joinRoom(clientSocket, roomId);

    assert.deepEqual(waitingRoom, {
      roomId,
      playerList: [clientSocket.id],
      gameStatus: "waiting",
      currentTurn: clientSocket.id,
    });

    const monitoredEvents = [
      "room_update",
      "hand_update",
      "game_end",
      "action_error",
      "room_left",
    ];

    const events = collectSocketEvents(t, clientSocket, monitoredEvents);

    // Act — Invalid departure
    const rejectionResponse = waitForEvent(clientSocket, "action_error");

    if (payload === undefined) {
      clientSocket.emit("leave_room");
    } else {
      clientSocket.emit("leave_room", payload);
    }

    const actionError = await rejectionResponse;

    // Assert — Rejection
    const expectedError = {
      action: "leave_room",
      message: "Room ID is required.",
    };

    assert.deepEqual(actionError, expectedError);

    assert.deepEqual(events, {
      room_update: [],
      hand_update: [],
      game_end: [],
      action_error: [expectedError],
      room_left: [],
    });

    assert.equal(clientSocket.connected, true);

    // Act — Successful departure
    const leaveResponse = waitForEvent(clientSocket, "room_left");

    clientSocket.emit("leave_room", { roomId });

    const roomLeft = await leaveResponse;

    assert.deepEqual(roomLeft, { roomId });
    assert.equal(clientSocket.connected, true);

    // Assert — Recovery
    await assertActionRejected({
      clientSocket,
      action: "draw_card",
      payload: { roomId },
      expectedMessage: "Room not found.",
    });

    const recreatedRoom = await joinRoom(clientSocket, roomId);

    assert.deepEqual(recreatedRoom, waitingRoom);

    const expectedFinalEvents = {
      room_update: [recreatedRoom],
      hand_update: [],
      game_end: [],
      action_error: [
        expectedError,
        {
          action: "draw_card",
          message: "Room not found.",
        },
      ],
      room_left: [roomLeft],
    };

    assert.deepEqual(events, expectedFinalEvents);
    assert.equal(clientSocket.connected, true);
  });
}

test("Rejects leaving a nonexistent room without mutating existing membership", async (t) => {
  const { clients } = await createTestContext(t, 1);
  const [clientSocket] = clients;

  const roomIdA = "room-a";

  const waitingRoom = await joinRoom(clientSocket, roomIdA);

  assert.deepEqual(waitingRoom, {
    roomId: roomIdA,
    playerList: [clientSocket.id],
    gameStatus: "waiting",
    currentTurn: clientSocket.id,
  });

  const monitoredEvents = [
    "room_update",
    "hand_update",
    "game_end",
    "action_error",
    "room_left",
  ];

  const events = collectSocketEvents(t, clientSocket, monitoredEvents);

  await assertActionRejected({
    clientSocket,
    action: "leave_room",
    payload: {
      roomId: "nonexistent-room",
    },
    expectedMessage: "Room not found.",
  });

  const expectedError = {
    action: "leave_room",
    message: "Room not found.",
  };

  assert.deepEqual(events, {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [expectedError],
    room_left: [],
  });

  assert.equal(clientSocket.connected, true);

  // Act — Successful departure
  const leaveResponse = waitForEvent(clientSocket, "room_left");

  clientSocket.emit("leave_room", { roomId: roomIdA });

  const roomLeft = await leaveResponse;

  assert.deepEqual(roomLeft, { roomId: roomIdA });
  assert.equal(clientSocket.connected, true);

  // Assert — Recovery
  await assertActionRejected({
    clientSocket,
    action: "draw_card",
    payload: { roomId: roomIdA },
    expectedMessage: "Room not found.",
  });

  const recreatedRoom = await joinRoom(clientSocket, roomIdA);

  assert.deepEqual(recreatedRoom, waitingRoom);

  const expectedFinalEvents = {
    room_update: [recreatedRoom],
    hand_update: [],
    game_end: [],
    action_error: [
      expectedError,
      {
        action: "draw_card",
        message: "Room not found.",
      },
    ],
    room_left: [roomLeft],
  };

  assert.deepEqual(events, expectedFinalEvents);
  assert.equal(clientSocket.connected, true);
});

test("Rejects leaving another player's room without mutating either room", async (t) => {
  // ...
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
  const roomIdA = "room-a";
  const roomIdB = "room-b";

  const { room, handOne, handTwo } = await startGame(
    clientOneSocket,
    clientTwoSocket,
    roomIdA,
  );

  assertInitialGameState({
    gameData,
    room,
    handOne,
    handTwo,
    clientOneSocket,
    clientTwoSocket,
  });

  const waitingRoomB = await joinRoom(clientThreeSocket, roomIdB);

  assert.equal(waitingRoomB.roomId, roomIdB);
  assert.equal(waitingRoomB.gameStatus, "waiting");

  assert.deepEqual(waitingRoomB.playerList, [clientThreeSocket.id]);

  assert.equal(waitingRoomB.currentTurn, clientThreeSocket.id);

  const monitoredEvents = [
    "room_update",
    "hand_update",
    "game_end",
    "action_error",
    "room_left",
  ];

  const eventsOne = collectSocketEvents(t, clientOneSocket, monitoredEvents);

  const eventsTwo = collectSocketEvents(t, clientTwoSocket, monitoredEvents);

  const eventsThree = collectSocketEvents(
    t,
    clientThreeSocket,
    monitoredEvents,
  );

  // Unauthorized departure
  await assertActionRejected({
    clientSocket: clientThreeSocket,
    action: "leave_room",
    payload: {
      roomId: roomIdA,
    },
    expectedMessage: "You are not a member of this room.",
  });

  const expectedError = {
    action: "leave_room",
    message: "You are not a member of this room.",
  };

  const expectedEventsPlayerOne = {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [],
    room_left: [],
  };

  const expectedEventsPlayerTwo = {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [],
    room_left: [],
  };

  const expectedEventsPlayerThree = {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [expectedError],
    room_left: [],
  };

  assert.deepEqual(eventsOne, expectedEventsPlayerOne);
  assert.deepEqual(eventsTwo, expectedEventsPlayerTwo);
  assert.deepEqual(eventsThree, expectedEventsPlayerThree);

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
      roomId: roomIdA,
    },
  });

  assertDrawCardRecovery({
    roomId: roomIdA,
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

  const leaveResponse = waitForEvent(clientThreeSocket, "room_left");

  clientThreeSocket.emit("leave_room", {
    roomId: roomIdB,
  });

  const roomLeft = await leaveResponse;

  const expectedRoomLeft = {
    roomId: roomIdB,
  };

  assert.deepEqual(roomLeft, expectedRoomLeft);

  const expectedFinalEventsPlayerOne = {
    room_update: [updatedRoomOne],
    hand_update: [updatedHand],
    game_end: [],
    action_error: [],
    room_left: [],
  };

  const expectedFinalEventsPlayerTwo = {
    room_update: [updatedRoomTwo],
    hand_update: [],
    game_end: [],
    action_error: [],
    room_left: [],
  };
  const expectedFinalEventsPlayerThree = {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [expectedError],
    room_left: [expectedRoomLeft],
  };

  assert.deepEqual(eventsOne, expectedFinalEventsPlayerOne);
  assert.deepEqual(eventsTwo, expectedFinalEventsPlayerTwo);
  assert.deepEqual(eventsThree, expectedFinalEventsPlayerThree);

  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);
  assert.equal(clientThreeSocket.connected, true);
});

test("Rejects repeated departure from an existing room without producing duplicate departure events", async (t) => {
  const gameData = createDefaultGameData();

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
    "room_left",
  ];

  const eventsOne = collectSocketEvents(t, clientOneSocket, monitoredEvents);

  const eventsTwo = collectSocketEvents(t, clientTwoSocket, monitoredEvents);

  const leaveResponse = waitForEvent(clientOneSocket, "room_left");

  const roomResponse = waitForEvent(clientTwoSocket, "room_update");

  const gameEndResponse = waitForEvent(clientTwoSocket, "game_end");

  clientOneSocket.emit("leave_room", { roomId });

  const [roomLeft, finishedRoom, gameEnd] = await Promise.all([
    leaveResponse,
    roomResponse,
    gameEndResponse,
  ]);

  assert.deepEqual(roomLeft, { roomId });

  assert.deepEqual(finishedRoom, {
    roomId,
    playerList: [clientTwoSocket.id],
    gameStatus: "finished",
    currentTurn: null,
    topDiscardCard: gameData.initialDiscardCard,
    playerCardCounts: {
      [clientTwoSocket.id]: handTwo.playerHand.length,
    },
    winner: clientTwoSocket.id,
  });

  assert.deepEqual(gameEnd, {
    roomId,
    winner: clientTwoSocket.id,
  });

  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);

  await assertActionRejected({
    clientSocket: clientOneSocket,
    action: "leave_room",
    payload: { roomId },
    expectedMessage: "You are not a member of this room.",
  });

  await assertActionRejected({
    clientSocket: clientTwoSocket,
    action: "draw_card",
    payload: { roomId },
    expectedMessage: "Game is not active.",
  });

  const expectedEventsPlayerOne = {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [
      {
        action: "leave_room",
        message: "You are not a member of this room.",
      },
    ],
    room_left: [roomLeft],
  };

  const expectedEventsPlayerTwo = {
    room_update: [finishedRoom],
    hand_update: [],
    game_end: [gameEnd],
    action_error: [
      {
        action: "draw_card",
        message: "Game is not active.",
      },
    ],
    room_left: [],
  };

  assert.deepEqual(eventsOne, expectedEventsPlayerOne);
  assert.deepEqual(eventsTwo, expectedEventsPlayerTwo);

  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);
});
