const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  createTestContext,
  joinRoom,
  startGame,
  performGameplayAction,
} = require("../helpers/fixtures");
const {
  assertActionRejected,
  assertInitialGameState,
  assertDrawCardRecovery,
} = require("../helpers/assertions");
const { collectSocketEvents, waitForEvent } = require("../helpers/socket");
const { arrangeDeck, alternateArrays } = require("../helpers/deck");
const { createDefaultGameData } = require("../helpers/game-data");

test("Rejects joining another room while already belonging to a waiting room", async (t) => {
  // Arrange
  const initialHandSize = 7;

  const { clients } = await createTestContext(t, 3);

  const [clientOneSocket, clientTwoSocket, clientThreeSocket] = clients;

  const roomIdA = "room-a";
  const roomIdB = "room-b";

  const waitingRoomA = await joinRoom(clientOneSocket, roomIdA);

  assert.equal(waitingRoomA.roomId, roomIdA);
  assert.equal(waitingRoomA.gameStatus, "waiting");
  assert.deepEqual(waitingRoomA.playerList, [clientOneSocket.id]);
  assert.equal(waitingRoomA.currentTurn, clientOneSocket.id);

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
    clientSocket: clientOneSocket,
    action: "join_room",
    payload: {
      roomId: roomIdB,
    },
    expectedMessage: "Leave your current room before joining another room.",
  });

  const expectedError = {
    action: "join_room",
    message: "Leave your current room before joining another room.",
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
  const expectedEventsPlayerThree = {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [],
  };

  assert.deepEqual(eventsOne, expectedEventsPlayerOne);
  assert.deepEqual(eventsTwo, expectedEventsPlayerTwo);
  assert.deepEqual(eventsThree, expectedEventsPlayerThree);

  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);
  assert.equal(clientThreeSocket.connected, true);

  const waitingRoomB = await joinRoom(clientThreeSocket, roomIdB);

  assert.equal(waitingRoomB.roomId, roomIdB);
  assert.equal(waitingRoomB.gameStatus, "waiting");

  assert.deepEqual(waitingRoomB.playerList, [clientThreeSocket.id]);

  assert.equal(waitingRoomB.currentTurn, clientThreeSocket.id);

  const roomResponseOne = waitForEvent(clientOneSocket, "room_update");

  const roomResponseTwo = waitForEvent(clientTwoSocket, "room_update");

  const handResponseOne = waitForEvent(clientOneSocket, "hand_update");

  const handResponseTwo = waitForEvent(clientTwoSocket, "hand_update");

  clientTwoSocket.emit("join_room", {
    roomId: roomIdA,
  });

  const [roomOne, roomTwo, handOne, handTwo] = await Promise.all([
    roomResponseOne,
    roomResponseTwo,
    handResponseOne,
    handResponseTwo,
  ]);

  assert.deepEqual(roomOne, roomTwo);
  assert.equal(roomOne.roomId, roomIdA);
  assert.deepEqual(roomOne.playerList, [
    clientOneSocket.id,
    clientTwoSocket.id,
  ]);
  assert.equal(roomOne.gameStatus, "in_progress");
  assert.equal(roomOne.currentTurn, clientOneSocket.id);
  assert.equal(typeof roomOne?.topDiscardCard, "object");
  assert.equal(typeof roomOne.topDiscardCard?.color, "string");
  assert.equal(typeof roomOne?.topDiscardCard?.value, "string");
  assert.equal(handOne.playerId, clientOneSocket.id);
  assert.equal(handTwo.playerId, clientTwoSocket.id);
  assert.equal(handOne.playerHand.length, initialHandSize);
  assert.equal(
    roomOne.playerCardCounts[clientOneSocket.id],
    handOne.playerHand.length,
  );
  assert.equal(handTwo.playerHand.length, initialHandSize);
  assert.equal(
    roomOne.playerCardCounts[clientTwoSocket.id],
    handTwo.playerHand.length,
  );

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

  const expectedFinalEventsPlayerThree = {
    room_update: [waitingRoomB],
    hand_update: [],
    game_end: [],
    action_error: [],
  };

  assert.deepEqual(eventsOne, expectedFinalEventsPlayerOne);
  assert.deepEqual(eventsTwo, expectedFinalEventsPlayerTwo);
  assert.deepEqual(eventsThree, expectedFinalEventsPlayerThree);

  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);
  assert.equal(clientThreeSocket.connected, true);
});

test("Rejects joining another room while participating in an active game", async (t) => {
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
  ];

  const eventsOne = collectSocketEvents(t, clientOneSocket, monitoredEvents);

  const eventsTwo = collectSocketEvents(t, clientTwoSocket, monitoredEvents);

  const eventsThree = collectSocketEvents(
    t,
    clientThreeSocket,
    monitoredEvents,
  );

  for (const clientSocket of [clientOneSocket, clientTwoSocket]) {
    await assertActionRejected({
      clientSocket,
      action: "join_room",
      payload: {
        roomId: roomIdB,
      },
      expectedMessage: "Leave your current room before joining another room.",
    });
  }

  const expectedErrorOne = {
    action: "join_room",
    message: "Leave your current room before joining another room.",
  };

  const expectedEventsPlayerOne = {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [expectedErrorOne],
  };

  const expectedEventsPlayerTwo = {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [expectedErrorOne],
  };
  const expectedEventsPlayerThree = {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [],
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

  await assertActionRejected({
    clientSocket: clientThreeSocket,
    action: "draw_card",
    payload: {
      roomId: roomIdB,
    },
    expectedMessage: "Game is not active.",
  });

  const expectedErrorTwo = {
    action: "draw_card",
    message: "Game is not active.",
  };

  const expectedFinalEventsPlayerOne = {
    room_update: [updatedRoomOne],
    hand_update: [updatedHand],
    game_end: [],
    action_error: [expectedErrorOne],
  };

  const expectedFinalEventsPlayerTwo = {
    room_update: [updatedRoomTwo],
    hand_update: [],
    game_end: [],
    action_error: [expectedErrorOne],
  };
  const expectedFinalEventsPlayerThree = {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [expectedErrorTwo],
  };

  assert.deepEqual(eventsOne, expectedFinalEventsPlayerOne);
  assert.deepEqual(eventsTwo, expectedFinalEventsPlayerTwo);
  assert.deepEqual(eventsThree, expectedFinalEventsPlayerThree);

  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);
  assert.equal(clientThreeSocket.connected, true);
});

test("Rejects joining another room while belonging to a finished game", async (t) => {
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

  const roomResponse = waitForEvent(clientTwoSocket, "room_update");

  const gameEndResponse = waitForEvent(clientTwoSocket, "game_end");

  clientOneSocket.disconnect();

  const [finishedRoom, gameEnd] = await Promise.all([
    roomResponse,
    gameEndResponse,
  ]);

  assert.equal(finishedRoom.roomId, roomIdA);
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
    roomId: roomIdA,
    winner: clientTwoSocket.id,
  };

  assert.deepEqual(gameEnd, expectedGameEnd);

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
  ];

  const eventsTwo = collectSocketEvents(t, clientTwoSocket, monitoredEvents);

  const eventsThree = collectSocketEvents(
    t,
    clientThreeSocket,
    monitoredEvents,
  );

  await assertActionRejected({
    clientSocket: clientTwoSocket,
    action: "join_room",
    payload: {
      roomId: roomIdB,
    },
    expectedMessage: "Leave your current room before joining another room.",
  });

  const expectedErrorOne = {
    action: "join_room",
    message: "Leave your current room before joining another room.",
  };

  const expectedErrorTwo = {
    action: "draw_card",
    message: "Game is not active.",
  };

  const expectedEventsPlayerTwo = {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [expectedErrorOne],
  };
  const expectedEventsPlayerThree = {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [],
  };

  assert.deepEqual(eventsTwo, expectedEventsPlayerTwo);
  assert.deepEqual(eventsThree, expectedEventsPlayerThree);

  assert.equal(clientOneSocket.connected, false);
  assert.equal(clientTwoSocket.connected, true);
  assert.equal(clientThreeSocket.connected, true);

  await assertActionRejected({
    clientSocket: clientTwoSocket,
    action: "draw_card",
    payload: {
      roomId: roomIdA,
    },
    expectedMessage: "Game is not active.",
  });

  await assertActionRejected({
    clientSocket: clientThreeSocket,
    action: "draw_card",
    payload: {
      roomId: roomIdB,
    },
    expectedMessage: "Game is not active.",
  });

  const expectedFinalEventsPlayerTwo = {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [expectedErrorOne, expectedErrorTwo],
  };
  const expectedFinalEventsPlayerThree = {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [expectedErrorTwo],
  };

  assert.deepEqual(eventsTwo, expectedFinalEventsPlayerTwo);
  assert.deepEqual(eventsThree, expectedFinalEventsPlayerThree);

  assert.equal(clientOneSocket.connected, false);
  assert.equal(clientTwoSocket.connected, true);
  assert.equal(clientThreeSocket.connected, true);
});

test("Game room identifiers do not interfere with private socket rooms", async (t) => {
  const initialHandSize = 7;
  const { clients } = await createTestContext(t, 3);

  const [clientOneSocket, clientTwoSocket, clientThreeSocket] = clients;
  const roomIdB = "room-b";

  const waitingRoomB = await joinRoom(clientTwoSocket, roomIdB);

  const waitingRoomA = await joinRoom(clientOneSocket, clientTwoSocket.id);
  assert.equal(waitingRoomA.roomId, clientTwoSocket.id);
  assert.equal(waitingRoomA.gameStatus, "waiting");
  assert.deepEqual(waitingRoomA.playerList, [clientOneSocket.id]);
  assert.equal(waitingRoomA.currentTurn, clientOneSocket.id);

  await assertActionRejected({
    clientSocket: clientTwoSocket,
    action: "join_room",
    payload: {
      roomId: roomIdB,
    },
    expectedMessage: "You are already a member of this room.",
  });

  const monitoredEvents = [
    "room_update",
    "hand_update",
    "game_end",
    "action_error",
  ];

  const eventsOne = collectSocketEvents(t, clientOneSocket, monitoredEvents);

  const roomResponseOne = waitForEvent(clientTwoSocket, "room_update");

  const roomResponseTwo = waitForEvent(clientThreeSocket, "room_update");

  const handResponseOne = waitForEvent(clientTwoSocket, "hand_update");

  const handResponseTwo = waitForEvent(clientThreeSocket, "hand_update");

  clientThreeSocket.emit("join_room", {
    roomId: roomIdB,
  });

  const [roomOne, roomTwo, handOne, handTwo] = await Promise.all([
    roomResponseOne,
    roomResponseTwo,
    handResponseOne,
    handResponseTwo,
  ]);

  assert.deepEqual(roomOne, roomTwo);
  assert.equal(roomOne.roomId, roomIdB);
  assert.deepEqual(roomOne.playerList, [
    clientTwoSocket.id,
    clientThreeSocket.id,
  ]);
  assert.equal(roomOne.gameStatus, "in_progress");
  assert.equal(roomOne.currentTurn, clientTwoSocket.id);
  assert.equal(typeof roomOne?.topDiscardCard, "object");
  assert.equal(typeof roomOne.topDiscardCard?.color, "string");
  assert.equal(typeof roomOne?.topDiscardCard?.value, "string");
  assert.equal(handOne.playerId, clientTwoSocket.id);
  assert.equal(handTwo.playerId, clientThreeSocket.id);
  assert.equal(handOne.playerHand.length, initialHandSize);
  assert.equal(
    roomOne.playerCardCounts[clientTwoSocket.id],
    handOne.playerHand.length,
  );
  assert.equal(handTwo.playerHand.length, initialHandSize);
  assert.equal(
    roomOne.playerCardCounts[clientThreeSocket.id],
    handTwo.playerHand.length,
  );

  await assertActionRejected({
    clientSocket: clientOneSocket,
    action: "join_room",
    payload: {
      roomId: roomIdB,
    },
    expectedMessage: "Leave your current room before joining another room.",
  });

  const expectedError = {
    action: "join_room",
    message: "Leave your current room before joining another room.",
  };

  const expectedEventsPlayerOne = {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [expectedError],
  };

  assert.deepEqual(eventsOne, expectedEventsPlayerOne);

  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);
  assert.equal(clientThreeSocket.connected, true);
});

test("Game room broadcasts do not reach unrelated private socket rooms", async (t) => {
  const initialHandSize = 7;
  const { clients } = await createTestContext(t, 3);

  const [clientOneSocket, clientTwoSocket, clientThreeSocket] = clients;
  const roomId = clientThreeSocket.id;

  const monitoredEvents = [
    "room_update",
    "hand_update",
    "game_end",
    "action_error",
  ];

  const eventsThree = collectSocketEvents(
    t,
    clientThreeSocket,
    monitoredEvents,
  );

  const { room, handOne, handTwo } = await startGame(
    clientOneSocket,
    clientTwoSocket,
    roomId,
  );

  assert.equal(room.roomId, clientThreeSocket.id);
  assert.deepEqual(room.playerList, [clientOneSocket.id, clientTwoSocket.id]);
  assert.equal(room.gameStatus, "in_progress");
  assert.equal(room.currentTurn, clientOneSocket.id);
  assert.equal(handOne.playerHand.length, initialHandSize);
  assert.equal(
    room.playerCardCounts[clientOneSocket.id],
    handOne.playerHand.length,
  );
  assert.equal(handTwo.playerHand.length, initialHandSize);
  assert.equal(
    room.playerCardCounts[clientTwoSocket.id],
    handTwo.playerHand.length,
  );

  const { actingRoom: updatedRoomOne, otherRoom: updatedRoomTwo } =
    await performGameplayAction({
      actingSocket: clientOneSocket,
      otherSocket: clientTwoSocket,
      action: "draw_card",
      payload: {
        roomId,
      },
    });

  assert.deepEqual(updatedRoomOne, updatedRoomTwo);
  assert.equal(
    updatedRoomOne.playerCardCounts[clientOneSocket.id],
    handOne.playerHand.length + 1,
  );
  assert.equal(
    updatedRoomOne.playerCardCounts[clientTwoSocket.id],
    handTwo.playerHand.length,
  );
  assert.equal(updatedRoomOne.currentTurn, clientTwoSocket.id);
  assert.deepEqual(updatedRoomOne.topDiscardCard, room.topDiscardCard);

  await assertActionRejected({
    clientSocket: clientThreeSocket,
    action: "draw_card",
    payload: {
      roomId,
    },
    expectedMessage: "You are not a member of this room.",
  });

  const expectedError = {
    action: "draw_card",
    message: "You are not a member of this room.",
  };

  const expectedEventsPlayerThree = {
    room_update: [],
    hand_update: [],
    game_end: [],
    action_error: [expectedError],
  };

  assert.deepEqual(eventsThree, expectedEventsPlayerThree);
  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);
  assert.equal(clientThreeSocket.connected, true);
});
