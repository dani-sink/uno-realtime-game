const { test } = require("node:test");
const assert = require("node:assert/strict");

const {
  createTwoRoomTestContext,
  performGameplayAction,
} = require("../helpers/fixtures");

const { createDefaultGameData } = require("../helpers/game-data");

const {
  assertInitialGameState,
  assertDrawCardRecovery,
  assertNumberCardRecovery,
  assertActionRejected,
} = require("../helpers/assertions");

const { waitForEvent, collectSocketEvents } = require("../helpers/socket");

test("Multiple rooms initialize independently on the same server", async (t) => {
  // Arrange
  const gameDataA = createDefaultGameData();
  const gameDataB = createDefaultGameData();

  const { clients, gameA, gameB } = await createTwoRoomTestContext(
    t,
    gameDataA,
  );

  const [
    clientOneSocket,
    clientTwoSocket,
    clientThreeSocket,
    clientFourSocket,
  ] = clients;

  const {
    roomId: roomIdA,
    room: roomA,
    handOne: handOneA,
    handTwo: handTwoA,
  } = gameA;

  const {
    roomId: roomIdB,
    room: roomB,
    handOne: handOneB,
    handTwo: handTwoB,
  } = gameB;

  // Assert
  assertInitialGameState({
    gameData: gameDataA,
    room: roomA,
    handOne: handOneA,
    handTwo: handTwoA,
    clientOneSocket,
    clientTwoSocket,
  });

  assertInitialGameState({
    gameData: gameDataB,
    room: roomB,
    handOne: handOneB,
    handTwo: handTwoB,
    clientOneSocket: clientThreeSocket,
    clientTwoSocket: clientFourSocket,
  });

  // Verify room identities
  assert.equal(roomA.roomId, roomIdA);
  assert.equal(roomB.roomId, roomIdB);
  assert.notStrictEqual(roomA.roomId, roomB.roomId);

  // Verify room membership
  const roomAPlayerList = [clientOneSocket.id, clientTwoSocket.id];
  const roomBPlayerList = [clientThreeSocket.id, clientFourSocket.id];

  assert.deepEqual(roomA.playerList, roomAPlayerList);
  assert.deepEqual(roomB.playerList, roomBPlayerList);

  assert.ok(
    !roomA.playerList.some((playerId) => roomBPlayerList.includes(playerId)),
    "Rooms must not share any players.",
  );

  // Verify game statuses
  assert.equal(roomA.gameStatus, "in_progress");
  assert.equal(roomB.gameStatus, "in_progress");

  // Verify private hand ownership
  assert.equal(handOneA.playerId, clientOneSocket.id);
  assert.equal(handTwoA.playerId, clientTwoSocket.id);
  assert.equal(handOneB.playerId, clientThreeSocket.id);
  assert.equal(handTwoB.playerId, clientFourSocket.id);

  // Verify client connections
  [
    clientOneSocket,
    clientTwoSocket,
    clientThreeSocket,
    clientFourSocket,
  ].forEach((socket) => {
    assert.equal(socket.connected, true);
  });
});

test("Drawing a card in one room does not affect another room", async (t) => {
  // Arrange
  const gameDataA = createDefaultGameData();
  const gameDataB = createDefaultGameData();

  const expectedDrawnCard = {
    color: "blue",
    value: "0",
  };

  const nextDeckCard = {
    color: "yellow",
    value: "9",
  };

  const { clients, gameA, gameB } = await createTwoRoomTestContext(
    t,
    gameDataA,
    [expectedDrawnCard, nextDeckCard],
  );

  const [
    clientOneSocket,
    clientTwoSocket,
    clientThreeSocket,
    clientFourSocket,
  ] = clients;

  const {
    roomId: roomIdA,
    room: roomA,
    handOne: handOneA,
    handTwo: handTwoA,
  } = gameA;

  const {
    roomId: roomIdB,
    room: roomB,
    handOne: handOneB,
    handTwo: handTwoB,
  } = gameB;

  assertInitialGameState({
    gameData: gameDataA,
    room: roomA,
    handOne: handOneA,
    handTwo: handTwoA,
    clientOneSocket,
    clientTwoSocket,
  });

  assertInitialGameState({
    gameData: gameDataB,
    room: roomB,
    handOne: handOneB,
    handTwo: handTwoB,
    clientOneSocket: clientThreeSocket,
    clientTwoSocket: clientFourSocket,
  });

  const monitoredEvents = ["room_update", "hand_update"];

  const eventsThree = collectSocketEvents(
    t,
    clientThreeSocket,
    monitoredEvents,
  );

  const eventsFour = collectSocketEvents(t, clientFourSocket, monitoredEvents);

  // Act — Draw in Room A
  const {
    actingRoom: updatedRoomAOne,
    otherRoom: updatedRoomATwo,
    updatedHand: updatedHandA,
  } = await performGameplayAction({
    actingSocket: clientOneSocket,
    otherSocket: clientTwoSocket,
    action: "draw_card",
    payload: {
      roomId: roomIdA,
    },
  });

  // Assert — Room A state
  assertDrawCardRecovery({
    roomId: roomIdA,
    room: roomA,
    handOne: handOneA,
    updatedRoomOne: updatedRoomAOne,
    updatedRoomTwo: updatedRoomATwo,
    updatedHand: updatedHandA,
    clientOneSocket,
    clientTwoSocket,
    expectedHandOne: gameDataA.expectedHandOne,
    initialDiscardCard: gameDataA.initialDiscardCard,
    expectedDrawnCard,
  });

  // Act — Draw in Room B
  const {
    actingRoom: updatedRoomBOne,
    otherRoom: updatedRoomBTwo,
    updatedHand: updatedHandB,
  } = await performGameplayAction({
    actingSocket: clientThreeSocket,
    otherSocket: clientFourSocket,
    action: "draw_card",
    payload: {
      roomId: roomIdB,
    },
  });

  // Assert — Room B state
  assertDrawCardRecovery({
    roomId: roomIdB,
    room: roomB,
    handOne: handOneB,
    updatedRoomOne: updatedRoomBOne,
    updatedRoomTwo: updatedRoomBTwo,
    updatedHand: updatedHandB,
    clientOneSocket: clientThreeSocket,
    clientTwoSocket: clientFourSocket,
    expectedHandOne: gameDataB.expectedHandOne,
    initialDiscardCard: gameDataB.initialDiscardCard,
    expectedDrawnCard,
  });

  // Assert — Event isolation
  assert.deepEqual(eventsThree, {
    room_update: [updatedRoomBOne],
    hand_update: [updatedHandB],
  });
  assert.deepEqual(eventsFour, {
    room_update: [updatedRoomBTwo],
    hand_update: [],
  });

  // Verify client connections
  [
    clientOneSocket,
    clientTwoSocket,
    clientThreeSocket,
    clientFourSocket,
  ].forEach((socket) => {
    assert.equal(socket.connected, true);
  });
});

test("Playing a card in one room does not affect another room", async (t) => {
  // Arrange
  const cardPlayedA = {
    color: "blue",
    value: "3",
  };

  const cardPlayedB = {
    color: "red",
    value: "5",
  };

  const gameDataA = createDefaultGameData();
  const gameDataB = createDefaultGameData();

  gameDataA.expectedHandOne[1] = { ...cardPlayedA };
  gameDataB.expectedHandOne[1] = { ...cardPlayedA };

  const { clients, gameA, gameB } = await createTwoRoomTestContext(
    t,
    gameDataA,
  );

  const [
    clientOneSocket,
    clientTwoSocket,
    clientThreeSocket,
    clientFourSocket,
  ] = clients;

  const {
    roomId: roomIdA,
    room: roomA,
    handOne: handOneA,
    handTwo: handTwoA,
  } = gameA;

  const {
    roomId: roomIdB,
    room: roomB,
    handOne: handOneB,
    handTwo: handTwoB,
  } = gameB;

  assertInitialGameState({
    gameData: gameDataA,
    room: roomA,
    handOne: handOneA,
    handTwo: handTwoA,
    clientOneSocket,
    clientTwoSocket,
  });

  assertInitialGameState({
    gameData: gameDataB,
    room: roomB,
    handOne: handOneB,
    handTwo: handTwoB,
    clientOneSocket: clientThreeSocket,
    clientTwoSocket: clientFourSocket,
  });

  const monitoredEvents = ["room_update", "hand_update"];

  const eventsThree = collectSocketEvents(
    t,
    clientThreeSocket,
    monitoredEvents,
  );

  const eventsFour = collectSocketEvents(t, clientFourSocket, monitoredEvents);

  // Act — Play in Room A
  const {
    actingRoom: updatedRoomAOne,
    otherRoom: updatedRoomATwo,
    updatedHand: updatedHandA,
  } = await performGameplayAction({
    actingSocket: clientOneSocket,
    otherSocket: clientTwoSocket,
    action: "play_card",
    payload: {
      roomId: roomIdA,
      cardPlayed: cardPlayedA,
    },
  });

  // Assert — Room A state
  assertNumberCardRecovery({
    roomId: roomIdA,
    room: roomA,
    handOne: handOneA,
    updatedRoomOne: updatedRoomAOne,
    updatedRoomTwo: updatedRoomATwo,
    updatedHand: updatedHandA,
    clientOneSocket,
    clientTwoSocket,
    expectedHandOne: gameDataA.expectedHandOne,
    validPlayCard: cardPlayedA,
  });

  // Act — Play in Room B
  const {
    actingRoom: updatedRoomBOne,
    otherRoom: updatedRoomBTwo,
    updatedHand: updatedHandB,
  } = await performGameplayAction({
    actingSocket: clientThreeSocket,
    otherSocket: clientFourSocket,
    action: "play_card",
    payload: {
      roomId: roomIdB,
      cardPlayed: cardPlayedB,
    },
  });

  // Assert — Room B state
  assertNumberCardRecovery({
    roomId: roomIdB,
    room: roomB,
    handOne: handOneB,
    updatedRoomOne: updatedRoomBOne,
    updatedRoomTwo: updatedRoomBTwo,
    updatedHand: updatedHandB,
    clientOneSocket: clientThreeSocket,
    clientTwoSocket: clientFourSocket,
    expectedHandOne: gameDataB.expectedHandOne,
    validPlayCard: cardPlayedB,
  });

  // Assert — Event isolation
  assert.deepEqual(eventsThree, {
    room_update: [updatedRoomBOne],
    hand_update: [updatedHandB],
  });
  assert.deepEqual(eventsFour, {
    room_update: [updatedRoomBTwo],
    hand_update: [],
  });

  // Verify client connections
  [
    clientOneSocket,
    clientTwoSocket,
    clientThreeSocket,
    clientFourSocket,
  ].forEach((socket) => {
    assert.equal(socket.connected, true);
  });
});

test("Disconnecting a player in one room does not affect another room", async (t) => {
  // Arrange
  const gameDataA = createDefaultGameData();
  const gameDataB = createDefaultGameData();

  const expectedDrawnCard = {
    color: "blue",
    value: "0",
  };

  const nextDeckCard = {
    color: "yellow",
    value: "9",
  };

  const { clients, gameA, gameB } = await createTwoRoomTestContext(
    t,
    gameDataA,
    [expectedDrawnCard, nextDeckCard],
  );

  const [
    clientOneSocket,
    clientTwoSocket,
    clientThreeSocket,
    clientFourSocket,
  ] = clients;

  const {
    roomId: roomIdA,
    room: roomA,
    handOne: handOneA,
    handTwo: handTwoA,
  } = gameA;

  const {
    roomId: roomIdB,
    room: roomB,
    handOne: handOneB,
    handTwo: handTwoB,
  } = gameB;

  assertInitialGameState({
    gameData: gameDataA,
    room: roomA,
    handOne: handOneA,
    handTwo: handTwoA,
    clientOneSocket,
    clientTwoSocket,
  });

  assertInitialGameState({
    gameData: gameDataB,
    room: roomB,
    handOne: handOneB,
    handTwo: handTwoB,
    clientOneSocket: clientThreeSocket,
    clientTwoSocket: clientFourSocket,
  });

  const monitoredEvents = ["room_update", "hand_update", "game_end"];

  const eventsThree = collectSocketEvents(
    t,
    clientThreeSocket,
    monitoredEvents,
  );

  const eventsFour = collectSocketEvents(t, clientFourSocket, monitoredEvents);

  // Act — Disconnect Client 1

  const roomResponse = waitForEvent(clientTwoSocket, "room_update");

  const gameEndResponse = waitForEvent(clientTwoSocket, "game_end");

  clientOneSocket.disconnect();

  const [updatedRoomA, gameEndA] = await Promise.all([
    roomResponse,
    gameEndResponse,
  ]);

  // Assert — Room A state
  const expectedRoomAPayload = {
    roomId: roomIdA,
    playerList: [clientTwoSocket.id],
    gameStatus: "finished",
    currentTurn: null,
    topDiscardCard: gameDataA.initialDiscardCard,
    playerCardCounts: {
      [clientTwoSocket.id]: handTwoA.playerHand.length,
    },
    winner: clientTwoSocket.id,
  };

  assert.deepEqual(updatedRoomA, expectedRoomAPayload);

  const expectedGameAEndPayload = {
    roomId: roomIdA,
    winner: clientTwoSocket.id,
  };

  assert.deepEqual(gameEndA, expectedGameAEndPayload);

  assert.equal(clientOneSocket.connected, false);
  assert.equal(clientTwoSocket.connected, true);

  // Act — Draw in Room B
  const {
    actingRoom: updatedRoomBOne,
    otherRoom: updatedRoomBTwo,
    updatedHand: updatedHandB,
  } = await performGameplayAction({
    actingSocket: clientThreeSocket,
    otherSocket: clientFourSocket,
    action: "draw_card",
    payload: {
      roomId: roomIdB,
    },
  });

  // Assert — Room B state
  assertDrawCardRecovery({
    roomId: roomIdB,
    room: roomB,
    handOne: handOneB,
    updatedRoomOne: updatedRoomBOne,
    updatedRoomTwo: updatedRoomBTwo,
    updatedHand: updatedHandB,
    clientOneSocket: clientThreeSocket,
    clientTwoSocket: clientFourSocket,
    expectedHandOne: gameDataB.expectedHandOne,
    initialDiscardCard: gameDataB.initialDiscardCard,
    expectedDrawnCard,
  });

  // Assert — Event isolation
  assert.deepEqual(eventsThree, {
    room_update: [updatedRoomBOne],
    hand_update: [updatedHandB],
    game_end: [],
  });
  assert.deepEqual(eventsFour, {
    room_update: [updatedRoomBTwo],
    hand_update: [],
    game_end: [],
  });

  // Assert — Client connections
  assert.equal(clientOneSocket.connected, false);

  [clientTwoSocket, clientThreeSocket, clientFourSocket].forEach((socket) => {
    assert.equal(socket.connected, true);
  });
});

const crossRoomActionTestCases = [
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

for (const { action, additionalPayload } of crossRoomActionTestCases) {
  test(`Rejects ${action} from a player outside the room`, async (t) => {
    // Arrange
    const gameDataA = createDefaultGameData();
    const gameDataB = createDefaultGameData();

    const expectedDrawnCard = {
      color: "blue",
      value: "0",
    };

    const nextDeckCard = {
      color: "yellow",
      value: "9",
    };

    const { clients, gameA, gameB } = await createTwoRoomTestContext(
      t,
      gameDataA,
      [expectedDrawnCard, nextDeckCard],
    );

    const [
      clientOneSocket,
      clientTwoSocket,
      clientThreeSocket,
      clientFourSocket,
    ] = clients;

    const {
      roomId: roomIdA,
      room: roomA,
      handOne: handOneA,
      handTwo: handTwoA,
    } = gameA;

    const {
      roomId: roomIdB,
      room: roomB,
      handOne: handOneB,
      handTwo: handTwoB,
    } = gameB;

    assertInitialGameState({
      gameData: gameDataA,
      room: roomA,
      handOne: handOneA,
      handTwo: handTwoA,
      clientOneSocket,
      clientTwoSocket,
    });

    assertInitialGameState({
      gameData: gameDataB,
      room: roomB,
      handOne: handOneB,
      handTwo: handTwoB,
      clientOneSocket: clientThreeSocket,
      clientTwoSocket: clientFourSocket,
    });

    // Verify the authorization precondition
    assert.ok(roomA.playerList.includes(clientOneSocket.id));
    assert.ok(!roomB.playerList.includes(clientOneSocket.id));

    // Define the monitored events
    const monitoredEvents = [
      "room_update",
      "hand_update",
      "game_end",
      "action_error",
    ];

    const [eventsOne, eventsTwo, eventsThree, eventsFour] = clients.map(
      (socket) => collectSocketEvents(t, socket, monitoredEvents),
    );

    // Act and Assert — Unauthorized action
    await assertActionRejected({
      clientSocket: clientOneSocket,
      action,
      payload: {
        roomId: roomIdB,
        ...additionalPayload,
      },
      expectedMessage: "You are not a member of this room.",
    });

    const expectedError = {
      action,
      message: "You are not a member of this room.",
    };

    // Act — Valid draw in Room B
    const {
      actingRoom: updatedRoomBOne,
      otherRoom: updatedRoomBTwo,
      updatedHand: updatedHandB,
    } = await performGameplayAction({
      actingSocket: clientThreeSocket,
      otherSocket: clientFourSocket,
      action: "draw_card",
      payload: {
        roomId: roomIdB,
      },
    });

    // Assert — Room B state preservation
    assertDrawCardRecovery({
      roomId: roomIdB,
      room: roomB,
      handOne: handOneB,
      updatedRoomOne: updatedRoomBOne,
      updatedRoomTwo: updatedRoomBTwo,
      updatedHand: updatedHandB,
      clientOneSocket: clientThreeSocket,
      clientTwoSocket: clientFourSocket,
      expectedHandOne: gameDataB.expectedHandOne,
      initialDiscardCard: gameDataB.initialDiscardCard,
      expectedDrawnCard,
    });

    // Act — Valid draw in Room A
    const {
      actingRoom: updatedRoomAOne,
      otherRoom: updatedRoomATwo,
      updatedHand: updatedHandA,
    } = await performGameplayAction({
      actingSocket: clientOneSocket,
      otherSocket: clientTwoSocket,
      action: "draw_card",
      payload: {
        roomId: roomIdA,
      },
    });

    // Assert — Room A state preservation
    assertDrawCardRecovery({
      roomId: roomIdA,
      room: roomA,
      handOne: handOneA,
      updatedRoomOne: updatedRoomAOne,
      updatedRoomTwo: updatedRoomATwo,
      updatedHand: updatedHandA,
      clientOneSocket,
      clientTwoSocket,
      expectedHandOne: gameDataA.expectedHandOne,
      initialDiscardCard: gameDataA.initialDiscardCard,
      expectedDrawnCard,
    });

    // Assert — Event isolation
    assert.deepEqual(eventsOne, {
      room_update: [updatedRoomAOne],
      hand_update: [updatedHandA],
      game_end: [],
      action_error: [expectedError],
    });

    assert.deepEqual(eventsTwo, {
      room_update: [updatedRoomATwo],
      hand_update: [],
      game_end: [],
      action_error: [],
    });

    assert.deepEqual(eventsThree, {
      room_update: [updatedRoomBOne],
      hand_update: [updatedHandB],
      game_end: [],
      action_error: [],
    });

    assert.deepEqual(eventsFour, {
      room_update: [updatedRoomBTwo],
      hand_update: [],
      game_end: [],
      action_error: [],
    });

    // Assert — Client connections
    [
      clientOneSocket,
      clientTwoSocket,
      clientThreeSocket,
      clientFourSocket,
    ].forEach((socket) => {
      assert.equal(socket.connected, true);
    });
  });
}
