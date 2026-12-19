const { test } = require("node:test");
const assert = require("node:assert/strict");

const {
  createDeterministicTestContext,
  createTestContext,
  joinRoom,
  startGame,
  performGameplayAction,
} = require("../helpers/fixtures");

const { waitForEvent, collectSocketEvents } = require("../helpers/socket");

const { createDefaultGameData } = require("../helpers/game-data");

const {
  assertInitialGameState,
  assertActionRejected,
  assertWaitingRoomState,
  assertDrawCardRecovery,
} = require("../helpers/assertions");

const { arrangeDeck, alternateArrays } = require("../helpers/deck");

async function disconnectAndWait(serverInstance, clientSocket) {
  // Retrieve the corresponding server-side socket.
  const serverSocket = serverInstance.io.sockets.sockets.get(clientSocket.id);

  // Verify that the server-side socket exists.
  assert.ok(serverSocket);

  // Register the server-side disconnection listener.
  const disconnectResponse = waitForEvent(serverSocket, "disconnect");

  // Disconnect the client.
  clientSocket.disconnect();

  // Wait for the server to complete disconnection processing.
  await disconnectResponse;
}

async function completeNumberCardGame(t) {
  // Prepare deterministic game data
  const gameData = createDefaultGameData();

  gameData.expectedHandOne = [
    { color: "red", value: "1" },
    { color: "red", value: "2" },
    { color: "red", value: "3" },
    { color: "red", value: "4" },
    { color: "red", value: "5" },
    { color: "red", value: "6" },
    { color: "red", value: "7" },
  ];

  gameData.initialDiscardCard = {
    color: "red",
    value: "0",
  };

  const expectedDrawnCards = [
    { color: "blue", value: "0" },
    { color: "yellow", value: "9" },
    { color: "green", value: "0" },
    { color: "yellow", value: "0" },
    { color: "blue", value: "1" },
    { color: "green", value: "1" },
  ];

  // Initialize the game
  const { clients } = await createDeterministicTestContext(
    t,
    gameData,
    expectedDrawnCards,
  );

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

  // Play and validate the first six rounds
  const initialHandSizeOne = gameData.expectedHandOne.length;
  const initialHandSizeTwo = gameData.expectedHandTwo.length;

  const roundsBeforeVictory = initialHandSizeOne - 1;

  for (let i = 0; i < roundsBeforeVictory; i++) {
    const cardToPlay = gameData.expectedHandOne[i];
    const expectedDrawnCard = expectedDrawnCards[i];

    // Player 1 plays a card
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
        cardPlayed: cardToPlay,
      },
    });

    // Verify Player 1's action
    assert.deepEqual(roomAfterPlayOne, roomAfterPlayTwo);
    assert.equal(roomAfterPlayOne.gameStatus, "in_progress");
    assert.equal(roomAfterPlayOne.currentTurn, clientTwoSocket.id);
    assert.deepEqual(roomAfterPlayOne.topDiscardCard, cardToPlay);
    assert.equal(
      roomAfterPlayOne.playerCardCounts[clientOneSocket.id],
      initialHandSizeOne - (i + 1),
    );
    assert.equal(
      roomAfterPlayOne.playerCardCounts[clientTwoSocket.id],
      initialHandSizeTwo + i,
    );
    assert.equal(handAfterPlay.playerId, clientOneSocket.id);

    const expectedRemainingHandOne = gameData.expectedHandOne.slice(i + 1);
    assert.deepEqual(handAfterPlay.playerHand, expectedRemainingHandOne);
    assert.equal(
      roomAfterPlayOne.playerCardCounts[clientOneSocket.id],
      handAfterPlay.playerHand.length,
    );

    // Player 2 draws a card
    const {
      actingRoom: roomAfterDrawTwo,
      otherRoom: roomAfterDrawOne,
      updatedHand: handAfterDraw,
    } = await performGameplayAction({
      actingSocket: clientTwoSocket,
      otherSocket: clientOneSocket,
      action: "draw_card",
      payload: {
        roomId,
      },
    });

    // Verify Player 2's action
    assert.deepEqual(roomAfterDrawTwo, roomAfterDrawOne);
    assert.equal(roomAfterDrawTwo.gameStatus, "in_progress");
    assert.equal(roomAfterDrawTwo.currentTurn, clientOneSocket.id);
    assert.deepEqual(roomAfterDrawTwo.topDiscardCard, cardToPlay);
    assert.equal(
      roomAfterDrawTwo.playerCardCounts[clientOneSocket.id],
      initialHandSizeOne - (i + 1),
    );
    assert.equal(
      roomAfterDrawTwo.playerCardCounts[clientTwoSocket.id],
      initialHandSizeTwo + (i + 1),
    );
    assert.equal(handAfterDraw.playerId, clientTwoSocket.id);

    const expectedUpdatedHandTwo = [
      ...gameData.expectedHandTwo,
      ...expectedDrawnCards.slice(0, i + 1),
    ];
    assert.deepEqual(handAfterDraw.playerHand, expectedUpdatedHandTwo);
    assert.equal(
      roomAfterDrawTwo.playerCardCounts[clientTwoSocket.id],
      handAfterDraw.playerHand.length,
    );

    assert.deepEqual(handAfterDraw.drawnCards, [expectedDrawnCard]);
  }

  // Play the final card
  const finalCard = gameData.expectedHandOne.at(-1);

  const gameEndResponseOne = waitForEvent(clientOneSocket, "game_end");

  const gameEndResponseTwo = waitForEvent(clientTwoSocket, "game_end");

  const [finalAction, gameEndOne, gameEndTwo] = await Promise.all([
    performGameplayAction({
      actingSocket: clientOneSocket,
      otherSocket: clientTwoSocket,
      action: "play_card",
      payload: {
        roomId,
        cardPlayed: finalCard,
      },
    }),
    gameEndResponseOne,
    gameEndResponseTwo,
  ]);

  const {
    actingRoom: finalRoomOne,
    otherRoom: finalRoomTwo,
    updatedHand: finalHandOne,
  } = finalAction;

  // Return the final game responses
  return {
    gameData,
    expectedDrawnCards,
    clientOneSocket,
    clientTwoSocket,
    roomId,
    finalCard,
    finalRoomOne,
    finalRoomTwo,
    finalHandOne,
    gameEndOne,
    gameEndTwo,
  };
}

test("Playing the final card ends the game and declares the winner", async (t) => {
  // Arrange and Act
  const {
    gameData,
    expectedDrawnCards,
    clientOneSocket,
    clientTwoSocket,
    roomId,
    finalCard,
    finalRoomOne,
    finalRoomTwo,
    finalHandOne,
    gameEndOne,
    gameEndTwo,
  } = await completeNumberCardGame(t);

  // Assert — Final game state
  assert.deepEqual(finalRoomOne, finalRoomTwo);
  assert.equal(finalRoomOne.roomId, roomId);
  assert.deepEqual(finalRoomOne.playerList, [
    clientOneSocket.id,
    clientTwoSocket.id,
  ]);
  assert.equal(finalRoomOne.gameStatus, "finished");
  assert.equal(finalRoomOne.winner, clientOneSocket.id);
  assert.deepEqual(finalRoomOne.topDiscardCard, finalCard);
  assert.equal(finalRoomOne.playerCardCounts[clientOneSocket.id], 0);
  assert.equal(
    finalRoomOne.playerCardCounts[clientTwoSocket.id],
    gameData.expectedHandTwo.length + expectedDrawnCards.length,
  );

  assert.equal(finalHandOne.playerId, clientOneSocket.id);
  assert.deepEqual(finalHandOne.playerHand, []);
  assert.equal(
    finalRoomOne.playerCardCounts[clientOneSocket.id],
    finalHandOne.playerHand.length,
  );

  const expectedGameEnd = {
    roomId,
    winner: clientOneSocket.id,
  };

  assert.deepEqual(gameEndOne, expectedGameEnd);
  assert.deepEqual(gameEndTwo, expectedGameEnd);

  // Verify client connections
  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);

  // Verify that the finished game has no active turn
  assert.equal(finalRoomOne.currentTurn, null);
});

const postGameActionTestCases = [
  {
    action: "play_card",
    additionalPayload: {
      cardPlayed: {
        color: "red",
        value: "2",
      },
    },
  },
  {
    action: "draw_card",
    additionalPayload: {},
  },
];

for (const { action, additionalPayload } of postGameActionTestCases) {
  test(`Rejects ${action} after the game finishes`, async (t) => {
    // Arrange — Complete a game
    const {
      clientOneSocket,
      clientTwoSocket,
      roomId,
      finalRoomOne,
      finalRoomTwo,
    } = await completeNumberCardGame(t);

    // Verify the finished-game preconditions
    assert.deepEqual(finalRoomOne, finalRoomTwo);
    assert.equal(finalRoomOne.gameStatus, "finished");
    assert.equal(finalRoomOne.winner, clientOneSocket.id);
    assert.equal(finalRoomOne.currentTurn, null);
    assert.equal(clientOneSocket.connected, true);
    assert.equal(clientTwoSocket.connected, true);

    // Register event collectors
    const monitoredEvents = [
      "room_update",
      "hand_update",
      "game_end",
      "action_error",
    ];

    const eventsOne = collectSocketEvents(t, clientOneSocket, monitoredEvents);

    const eventsTwo = collectSocketEvents(t, clientTwoSocket, monitoredEvents);

    // Act and Assert — Winner attempts action
    await assertActionRejected({
      clientSocket: clientOneSocket,
      action,
      payload: {
        roomId,
        ...additionalPayload,
      },
      expectedMessage: "Game is not active.",
    });

    // Act and Assert — Opponent attempts action
    await assertActionRejected({
      clientSocket: clientTwoSocket,
      action,
      payload: {
        roomId,
        ...additionalPayload,
      },
      expectedMessage: "Game is not active.",
    });

    // Assert — No unexpected events
    const expectedError = {
      action,
      message: "Game is not active.",
    };

    const expectedEvents = {
      room_update: [],
      hand_update: [],
      game_end: [],
      action_error: [expectedError],
    };

    assert.deepEqual(eventsOne, expectedEvents);
    assert.deepEqual(eventsTwo, expectedEvents);

    // Verify client connections
    assert.equal(clientOneSocket.connected, true);
    assert.equal(clientTwoSocket.connected, true);
  });
}

const disconnectionVictoryTestCases = [
  {
    name: "current player",
    disconnectingPlayerIndex: 0,
  },
  {
    name: "waiting player",
    disconnectingPlayerIndex: 1,
  },
];

for (const {
  name,
  disconnectingPlayerIndex,
} of disconnectionVictoryTestCases) {
  test(`Disconnecting the ${name} declares the remaining player the winner`, async (t) => {
    // Arrange — Initialize an active game
    // Prepare deterministic game data
    const gameData = createDefaultGameData();

    // Initialize the game
    const { clients } = await createDeterministicTestContext(t, gameData);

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

    assert.equal(room.gameStatus, "in_progress");

    // Identify the disconnecting and remaining players
    const disconnectingSocket = clients[disconnectingPlayerIndex];

    const remainingSocket = clients[1 - disconnectingPlayerIndex];

    const disconnectingPlayerId = disconnectingSocket.id;
    const remainingPlayerId = remainingSocket.id;

    // Register event collectors and response listeners
    const events = collectSocketEvents(t, remainingSocket, [
      "room_update",
      "hand_update",
      "game_end",
      "action_error",
    ]);

    const roomResponse = waitForEvent(remainingSocket, "room_update");

    const gameEndResponse = waitForEvent(remainingSocket, "game_end");

    // Act — Disconnect the selected player
    disconnectingSocket.disconnect();

    const [updatedRoom, gameEnd] = await Promise.all([
      roomResponse,
      gameEndResponse,
    ]);

    // Assert — Final shared state
    const expectedFinalRoom = {
      roomId,
      playerList: [remainingPlayerId],
      gameStatus: "finished",
      currentTurn: null,
      topDiscardCard: gameData.initialDiscardCard,
      playerCardCounts: {
        [remainingPlayerId]: room.playerCardCounts[remainingPlayerId],
      },
      winner: remainingPlayerId,
    };

    assert.deepEqual(updatedRoom, expectedFinalRoom);

    // Assert — Game completion event
    const expectedGameEnd = {
      roomId,
      winner: remainingPlayerId,
    };

    assert.deepEqual(gameEnd, expectedGameEnd);

    // Assert — No unexpected events
    const expectedEvents = {
      room_update: [updatedRoom],
      hand_update: [],
      game_end: [expectedGameEnd],
      action_error: [],
    };

    assert.deepEqual(events, expectedEvents);

    // Verify client connections
    assert.equal(disconnectingSocket.connected, false);
    assert.equal(remainingSocket.connected, true);
    assert.deepEqual(updatedRoom.playerList, [remainingPlayerId]);
    assert.equal(
      updatedRoom.playerCardCounts[disconnectingPlayerId],
      undefined,
    );
  });
}

const postGameDisconnectionTestCases = [
  {
    name: "winner",
    disconnectingPlayerIndex: 0,
  },
  {
    name: "losing player",
    disconnectingPlayerIndex: 1,
  },
];

for (const {
  name,
  disconnectingPlayerIndex,
} of postGameDisconnectionTestCases) {
  test(`Disconnecting the ${name} after game completion does not emit another game_end event`, async (t) => {
    // Arrange — Complete a game naturally
    const {
      clientOneSocket,
      clientTwoSocket,
      roomId,
      finalRoomOne,
      finalRoomTwo,
    } = await completeNumberCardGame(t);

    // Verify the finished-game preconditions
    assert.deepEqual(finalRoomOne, finalRoomTwo);
    assert.equal(finalRoomOne.gameStatus, "finished");
    assert.equal(finalRoomOne.winner, clientOneSocket.id);
    assert.equal(finalRoomOne.currentTurn, null);
    assert.equal(clientOneSocket.connected, true);
    assert.equal(clientTwoSocket.connected, true);

    // Identify the disconnecting and remaining players
    const clients = [clientOneSocket, clientTwoSocket];

    const disconnectingSocket = clients[disconnectingPlayerIndex];
    const remainingSocket = clients[1 - disconnectingPlayerIndex];

    const disconnectingPlayerId = disconnectingSocket.id;
    const remainingPlayerId = remainingSocket.id;

    const originalWinnerId = finalRoomOne.winner;

    // Register event collectors and room response listener
    const events = collectSocketEvents(t, remainingSocket, [
      "room_update",
      "hand_update",
      "game_end",
      "action_error",
    ]);

    // Act — Disconnect the selected player
    const roomResponse = waitForEvent(remainingSocket, "room_update");

    disconnectingSocket.disconnect();

    const updatedRoom = await roomResponse;

    // Assert — Final shared state
    const expectedFinalRoom = {
      roomId,
      playerList: [remainingPlayerId],
      gameStatus: "finished",
      currentTurn: null,
      topDiscardCard: finalRoomOne.topDiscardCard,
      playerCardCounts: {
        [remainingPlayerId]: finalRoomOne.playerCardCounts[remainingPlayerId],
      },
      winner: originalWinnerId,
    };

    assert.deepEqual(updatedRoom, expectedFinalRoom);

    // Synchronize remaining client responses
    await assertActionRejected({
      clientSocket: remainingSocket,
      action: "draw_card",
      payload: {
        roomId,
      },
      expectedMessage: "Game is not active.",
    });

    // Assert — No duplicate game completion event
    const expectedEvents = {
      room_update: [updatedRoom],
      hand_update: [],
      game_end: [],
      action_error: [
        {
          action: "draw_card",
          message: "Game is not active.",
        },
      ],
    };

    assert.deepEqual(events, expectedEvents);

    // Verify client connections
    assert.equal(disconnectingSocket.connected, false);
    assert.equal(remainingSocket.connected, true);
    assert.deepEqual(updatedRoom.playerList, [remainingPlayerId]);
    assert.equal(
      updatedRoom.playerCardCounts[disconnectingPlayerId],
      undefined,
    );
  });
}

test("An empty waiting room is deleted and can be recreated", async (t) => {
  // Arrange — Initialize two connected clients
  const { serverInstance, clients } = await createTestContext(t, 2);

  const [clientOneSocket, clientTwoSocket] = clients;

  const roomId = "room-1";

  // Create a waiting room
  const waitingRoom = await joinRoom(clientOneSocket, roomId);

  // Verify the initial waiting-room state
  assertWaitingRoomState({
    room: waitingRoom,
    roomId,
    clientSocket: clientOneSocket,
  });

  // Act — Disconnect the only room member
  await disconnectAndWait(serverInstance, clientOneSocket);

  assert.equal(clientOneSocket.connected, false);
  assert.equal(clientTwoSocket.connected, true);

  // Assert — The room no longer exists
  await assertActionRejected({
    clientSocket: clientTwoSocket,
    action: "draw_card",
    payload: {
      roomId,
    },
    expectedMessage: "Room not found.",
  });

  // Act — Reuse the room ID
  const recreatedRoom = await joinRoom(clientTwoSocket, roomId);

  // Assert — A fresh waiting room is created
  assertWaitingRoomState({
    room: recreatedRoom,
    roomId,
    clientSocket: clientTwoSocket,
  });

  // Verify client connections
  assert.equal(clientOneSocket.connected, false);
  assert.equal(clientTwoSocket.connected, true);
});

test("A completed room is deleted and can be recreated with fresh game state", async (t) => {
  // Arrange — Initialize four connected clients
  const gameData = createDefaultGameData();

  const cardPlayed = {
    color: "red",
    value: "5",
  };

  const expectedDrawnCard = {
    color: "blue",
    value: "0",
  };

  const nextDeckCard = {
    color: "yellow",
    value: "9",
  };

  const drawOrder = [
    ...alternateArrays(gameData.expectedHandOne, gameData.expectedHandTwo),
    gameData.initialDiscardCard,
    expectedDrawnCard,
    nextDeckCard,
  ];

  const { serverInstance, clients } = await createTestContext(t, 4, {
    shuffleInitialDeck: (deck) => arrangeDeck(deck, drawOrder),
  });

  const [
    clientOneSocket,
    clientTwoSocket,
    clientThreeSocket,
    clientFourSocket,
  ] = clients;

  const roomId = "room-1";

  // Initialize the first game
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

  // Modify the first game's state
  const { actingRoom: roomAfterPlayOne, otherRoom: roomAfterPlayTwo } =
    await performGameplayAction({
      actingSocket: clientOneSocket,
      otherSocket: clientTwoSocket,
      action: "play_card",
      payload: {
        roomId,
        cardPlayed,
      },
    });

  // Verify Player 1's action
  const initialHandSizeOne = gameData.expectedHandOne.length;
  const initialHandSizeTwo = gameData.expectedHandTwo.length;

  assert.deepEqual(roomAfterPlayOne, roomAfterPlayTwo);
  assert.equal(roomAfterPlayOne.gameStatus, "in_progress");
  assert.equal(roomAfterPlayOne.currentTurn, clientTwoSocket.id);
  assert.deepEqual(roomAfterPlayOne.topDiscardCard, cardPlayed);

  assert.equal(
    roomAfterPlayOne.playerCardCounts[clientOneSocket.id],
    initialHandSizeOne - 1,
  );
  assert.equal(
    roomAfterPlayOne.playerCardCounts[clientTwoSocket.id],
    initialHandSizeTwo,
  );

  const {
    actingRoom: roomAfterDrawTwo,
    otherRoom: roomAfterDrawOne,
    updatedHand: handAfterDraw,
  } = await performGameplayAction({
    actingSocket: clientTwoSocket,
    otherSocket: clientOneSocket,
    action: "draw_card",
    payload: {
      roomId,
    },
  });

  // Verify Player 2's action
  assert.deepEqual(roomAfterDrawTwo, roomAfterDrawOne);
  assert.equal(roomAfterDrawTwo.gameStatus, "in_progress");
  assert.equal(roomAfterDrawTwo.currentTurn, clientOneSocket.id);
  assert.deepEqual(roomAfterDrawTwo.topDiscardCard, cardPlayed);
  assert.equal(
    roomAfterDrawTwo.playerCardCounts[clientOneSocket.id],
    initialHandSizeOne - 1,
  );
  assert.equal(
    roomAfterDrawTwo.playerCardCounts[clientTwoSocket.id],
    initialHandSizeTwo + 1,
  );

  assert.deepEqual(handAfterDraw.drawnCards, [expectedDrawnCard]);

  // End the first game through disconnection
  const roomResponseOne = waitForEvent(clientTwoSocket, "room_update");
  const roomResponseTwo = waitForEvent(clientTwoSocket, "game_end");

  const clientOneSocketId = clientOneSocket.id;
  const clientTwoSocketId = clientTwoSocket.id;

  const [finalRoom, gameEnd] = await Promise.all([
    roomResponseOne,
    roomResponseTwo,
    disconnectAndWait(serverInstance, clientOneSocket),
  ]);

  const expectedFinalRoom = {
    roomId,
    playerList: [clientTwoSocket.id],
    gameStatus: "finished",
    currentTurn: null,
    winner: clientTwoSocket.id,
    topDiscardCard: cardPlayed,
    playerCardCounts: {
      [clientTwoSocket.id]: initialHandSizeTwo + 1,
    },
  };

  const expectedGameEnd = {
    roomId,
    winner: clientTwoSocket.id,
  };

  assert.deepEqual(finalRoom, expectedFinalRoom);
  assert.deepEqual(gameEnd, expectedGameEnd);

  // Verify that the completed room has been deleted
  await disconnectAndWait(serverInstance, clientTwoSocket);

  await assertActionRejected({
    clientSocket: clientThreeSocket,
    action: "draw_card",
    payload: {
      roomId,
    },
    expectedMessage: "Room not found.",
  });

  // Initialize a second game using the same room ID
  const {
    room: recreatedRoom,
    handOne: recreatedHandOne,
    handTwo: recreatedHandTwo,
  } = await startGame(clientThreeSocket, clientFourSocket, roomId);

  // Verify fresh game initialization
  assertInitialGameState({
    gameData,
    room: recreatedRoom,
    handOne: recreatedHandOne,
    handTwo: recreatedHandTwo,
    clientOneSocket: clientThreeSocket,
    clientTwoSocket: clientFourSocket,
  });

  assert.equal(recreatedRoom.roomId, roomId);
  assert.equal(recreatedRoom.gameStatus, "in_progress");
  assert.equal(recreatedRoom.currentTurn, clientThreeSocket.id);
  assert.deepEqual(recreatedRoom.playerList, [
    clientThreeSocket.id,
    clientFourSocket.id,
  ]);
  assert.deepEqual(recreatedRoom.topDiscardCard, gameData.initialDiscardCard);

  assert.equal(recreatedRoom.playerCardCounts[clientOneSocketId], undefined);
  assert.equal(recreatedRoom.playerCardCounts[clientTwoSocketId], undefined);
  assert.equal(
    recreatedRoom.playerCardCounts[clientThreeSocket.id],
    initialHandSizeOne,
  );
  assert.equal(
    recreatedRoom.playerCardCounts[clientFourSocket.id],
    initialHandSizeTwo,
  );

  assert.deepEqual(recreatedHandOne.playerHand, gameData.expectedHandOne);
  assert.deepEqual(recreatedHandTwo.playerHand, gameData.expectedHandTwo);

  assert.equal(recreatedRoom.winner ?? null, null);

  // Verify that the new game can perform gameplay actions
  const {
    actingRoom: newRoomAfterDrawOne,
    otherRoom: newRoomAfterDrawTwo,
    updatedHand: newHandAfterDraw,
  } = await performGameplayAction({
    actingSocket: clientThreeSocket,
    otherSocket: clientFourSocket,
    action: "draw_card",
    payload: {
      roomId,
    },
  });

  assertDrawCardRecovery({
    roomId,
    room: recreatedRoom,
    handOne: recreatedHandOne,
    updatedRoomOne: newRoomAfterDrawOne,
    updatedRoomTwo: newRoomAfterDrawTwo,
    updatedHand: newHandAfterDraw,
    clientOneSocket: clientThreeSocket,
    clientTwoSocket: clientFourSocket,
    expectedHandOne: gameData.expectedHandOne,
    initialDiscardCard: gameData.initialDiscardCard,
    expectedDrawnCard,
  });

  // Verify client connections
  assert.equal(clientOneSocket.connected, false);
  assert.equal(clientTwoSocket.connected, false);
  assert.equal(clientThreeSocket.connected, true);
  assert.equal(clientFourSocket.connected, true);
});
