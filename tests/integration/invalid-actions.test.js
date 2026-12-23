const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  createTestContext,
  createDeterministicTestContext,
  startGame,
  joinRoom,
  performGameplayAction,
} = require("../helpers/fixtures");
const { waitForEvent } = require("../helpers/socket");
const { createDefaultGameData } = require("../helpers/game-data");
const {
  assertInitialGameState,
  assertActionRejected,
  assertDrawCardRecovery,
  assertNumberCardRecovery,
  assertWaitingRoomState,
  assertGameInitialization,
} = require("../helpers/assertions");

test("Rejects playing a card when it is not the player's turn", async (t) => {
  // Arrange
  const gameData = createDefaultGameData();

  const { expectedHandOne, expectedHandTwo } = gameData;

  const invalidAttemptCard = expectedHandTwo[3];
  const validPlayCard = expectedHandOne[2];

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

  // Act and Assert — Invalid action
  await assertActionRejected({
    clientSocket: clientTwoSocket,
    action: "play_card",
    payload: {
      roomId,
      cardPlayed: invalidAttemptCard,
    },
    expectedMessage: "It is not your turn.",
  });

  // Act — Subsequent valid action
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
      cardPlayed: validPlayCard,
    },
  });

  // Assert — State preservation
  assertNumberCardRecovery({
    roomId,
    room,
    handOne,
    updatedRoomOne,
    updatedRoomTwo,
    updatedHand,
    clientOneSocket,
    clientTwoSocket,
    expectedHandOne,
    validPlayCard,
  });
});

test("Rejects drawing a card when it is not the player's turn", async (t) => {
  // Arrange
  const expectedDrawnCard = {
    color: "blue",
    value: "0",
  };

  const nextDeckCard = {
    color: "yellow",
    value: "9",
  };

  const gameData = createDefaultGameData();

  const { expectedHandOne, initialDiscardCard } = gameData;

  const { clients } = await createDeterministicTestContext(t, gameData, [
    expectedDrawnCard,
    nextDeckCard,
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

  // Act and Assert — Invalid action
  await assertActionRejected({
    clientSocket: clientTwoSocket,
    action: "draw_card",
    payload: { roomId },
    expectedMessage: "It is not your turn.",
  });

  // Act — Subsequent valid draw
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

  // Assert — State preservation
  assertDrawCardRecovery({
    roomId,
    room,
    handOne,
    updatedRoomOne,
    updatedRoomTwo,
    updatedHand,
    clientOneSocket,
    clientTwoSocket,
    expectedHandOne,
    initialDiscardCard,
    expectedDrawnCard,
  });
});

test("Rejects playing a card that is not in the player's hand", async (t) => {
  // Arrange
  const gameData = createDefaultGameData();

  const { expectedHandOne, expectedHandTwo } = gameData;

  const invalidAttemptCard = expectedHandTwo[3];
  const validPlayCard = expectedHandOne[2];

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

  // Act and Assert — Invalid action
  await assertActionRejected({
    clientSocket: clientOneSocket,
    action: "play_card",
    payload: {
      roomId,
      cardPlayed: invalidAttemptCard,
    },
    expectedMessage: "Card not found in hand.",
  });

  // Act — Subsequent valid action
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
      cardPlayed: validPlayCard,
    },
  });

  // Assert — State preservation
  assertNumberCardRecovery({
    roomId,
    room,
    handOne,
    updatedRoomOne,
    updatedRoomTwo,
    updatedHand,
    clientOneSocket,
    clientTwoSocket,
    expectedHandOne,
    validPlayCard,
  });
});

test("Rejects playing a card that does not match the discard", async (t) => {
  // Arrange
  const gameData = createDefaultGameData();

  const { expectedHandOne } = gameData;

  const invalidAttemptCard = expectedHandOne[1];
  const validPlayCard = expectedHandOne[2];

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

  // Act and Assert — Invalid action
  await assertActionRejected({
    clientSocket: clientOneSocket,
    action: "play_card",
    payload: {
      roomId,
      cardPlayed: invalidAttemptCard,
    },
    expectedMessage: "Invalid move. Card must match color, value, or be wild.",
  });

  // Act — Subsequent valid action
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
      cardPlayed: validPlayCard,
    },
  });

  // Assert — State preservation
  assertNumberCardRecovery({
    roomId,
    room,
    handOne,
    updatedRoomOne,
    updatedRoomTwo,
    updatedHand,
    clientOneSocket,
    clientTwoSocket,
    expectedHandOne,
    validPlayCard,
  });
});

const wildCardErrorTestCases = [
  {
    name: "without choosing a color",
    additionalPayload: {},
    expectedMessage: "No color chosen for wild card.",
  },
  {
    name: "with an invalid color",
    additionalPayload: {
      chosenColor: "purple",
    },
    expectedMessage: "Invalid color choice for wild card.",
  },
];

for (const {
  name,
  additionalPayload,
  expectedMessage,
} of wildCardErrorTestCases) {
  test(`Rejects playing a wild card ${name}`, async (t) => {
    // Arrange
    const gameData = createDefaultGameData();

    const { expectedHandOne } = gameData;

    const invalidAttemptCard = {
      color: "wild",
      value: "wild",
    };

    expectedHandOne[1] = invalidAttemptCard;

    const validPlayCard = expectedHandOne[2];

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

    // Act and Assert — Invalid action
    await assertActionRejected({
      clientSocket: clientOneSocket,
      action: "play_card",
      payload: {
        roomId,
        cardPlayed: invalidAttemptCard,
        ...additionalPayload,
      },
      expectedMessage,
    });

    // Act — Subsequent valid action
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
        cardPlayed: validPlayCard,
      },
    });

    // Assert — State preservation
    assertNumberCardRecovery({
      roomId,
      room,
      handOne,
      updatedRoomOne,
      updatedRoomTwo,
      updatedHand,
      clientOneSocket,
      clientTwoSocket,
      expectedHandOne,
      validPlayCard,
    });
  });
}

const gameplayActionTestCases = [
  {
    action: "play_card",
    additionalPayload: {
      cardPlayed: {
        color: "red",
        value: "5",
      },
    },
  },
  {
    action: "draw_card",
    additionalPayload: {},
  },
];

for (const { action, additionalPayload } of gameplayActionTestCases) {
  test(`Rejects ${action} in a nonexistent room`, async (t) => {
    // Arrange
    const { clients } = await createTestContext(t, 1);
    const [clientSocket] = clients;

    const roomId = "nonexistent-room";
    assert.equal(clientSocket.connected, true);

    // Act and Assert — Invalid action
    await assertActionRejected({
      clientSocket,
      action,
      payload: {
        roomId,
        ...additionalPayload,
      },
      expectedMessage: "Room not found.",
    });

    // Act — Join room
    const room = await joinRoom(clientSocket, roomId);

    // Assert — Successful room creation
    assertWaitingRoomState({
      room,
      roomId,
      clientSocket,
    });

    assert.equal(clientSocket.connected, true);
  });
}

for (const { action, additionalPayload } of gameplayActionTestCases) {
  test(`Rejects ${action} before the game starts`, async (t) => {
    // Arrange
    const gameData = createDefaultGameData();

    const { clients } = await createDeterministicTestContext(t, gameData);

    const [clientOneSocket, clientTwoSocket] = clients;

    const roomId = "waiting-room";

    const waitingRoom = await joinRoom(clientOneSocket, roomId);

    assertWaitingRoomState({
      room: waitingRoom,
      roomId,
      clientSocket: clientOneSocket,
    });

    assert.equal(clientTwoSocket.connected, true);

    // Act and Assert — Invalid action
    await assertActionRejected({
      clientSocket: clientOneSocket,
      action,
      payload: {
        roomId,
        ...additionalPayload,
      },
      expectedMessage: "Game is not active.",
    });

    // Act — Second player joins
    const sharedResponseOne = waitForEvent(clientOneSocket, "room_update");
    const sharedResponseTwo = waitForEvent(clientTwoSocket, "room_update");
    const privateResponseOne = waitForEvent(clientOneSocket, "hand_update");
    const privateResponseTwo = waitForEvent(clientTwoSocket, "hand_update");

    clientTwoSocket.emit("join_room", {
      roomId,
    });

    const [updatedRoomOne, updatedRoomTwo, updatedHandOne, updatedHandTwo] =
      await Promise.all([
        sharedResponseOne,
        sharedResponseTwo,
        privateResponseOne,
        privateResponseTwo,
      ]);

    // Assert — Successful game initialization
    assertGameInitialization({
      gameData,
      roomId,
      updatedRoomOne,
      updatedRoomTwo,
      updatedHandOne,
      updatedHandTwo,
      clientOneSocket,
      clientTwoSocket,
    });
  });
}
