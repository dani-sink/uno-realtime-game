const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createTestContext, startGame } = require("../helpers/fixtures");
const { waitForEvent } = require("../helpers/socket");
const { arrangeDeck, alternateArrays } = require("../helpers/deck");

test("Drawing a card increases hand size and advances the turn", async (t) => {
  // Arrange
  const { clients } = await createTestContext(t);
  const [clientOneSocket, clientTwoSocket] = clients;
  const roomId = "room-1";

  const { room, handOne, handTwo } = await startGame(
    clientOneSocket,
    clientTwoSocket,
    roomId,
  );

  // Act
  const roomResponseOne = waitForEvent(clientOneSocket, "room_update");
  const roomResponseTwo = waitForEvent(clientTwoSocket, "room_update");
  const handResponseOne = waitForEvent(clientOneSocket, "hand_update");

  clientOneSocket.emit("draw_card", { roomId });

  const [updatedRoomOne, updatedRoomTwo, updatedHand] = await Promise.all([
    roomResponseOne,
    roomResponseTwo,
    handResponseOne,
  ]);

  // Assert

  // Initial state
  const initialHandSize = 7;
  assert.equal(room.currentTurn, clientOneSocket.id);
  assert.equal(handOne.playerHand.length, initialHandSize);
  assert.equal(handTwo.playerHand.length, initialHandSize);

  // Shared gamed state
  const initialTopDiscardCard = room.topDiscardCard;
  assert.deepEqual(updatedRoomOne, updatedRoomTwo);
  assert.equal(updatedRoomOne.roomId, roomId);
  assert.deepEqual(updatedRoomOne.playerList, [
    clientOneSocket.id,
    clientTwoSocket.id,
  ]);
  assert.equal(updatedRoomOne.gameStatus, "in_progress");
  assert.equal(updatedRoomOne.currentTurn, clientTwoSocket.id);
  assert.equal(
    updatedRoomOne.playerCardCounts[clientOneSocket.id],
    room.playerCardCounts[clientOneSocket.id] + 1,
  );

  assert.equal(
    updatedRoomOne.playerCardCounts[clientTwoSocket.id],
    room.playerCardCounts[clientTwoSocket.id],
  );
  assert.deepEqual(updatedRoomOne.topDiscardCard, initialTopDiscardCard);

  // Private hand state
  assert.equal(updatedHand.playerId, clientOneSocket.id);
  assert.equal(updatedHand.playerHand.length, handOne.playerHand.length + 1);
  assert.ok(Array.isArray(updatedHand.drawnCards));
  assert.equal(updatedHand.drawnCards.length, 1);

  const drawnCard = updatedHand.drawnCards[0];
  assert.deepEqual(updatedHand.playerHand, [...handOne.playerHand, drawnCard]);
  assert.equal(
    updatedRoomOne.playerCardCounts[clientOneSocket.id],
    updatedHand.playerHand.length,
  );
});

const numberCardTestCases = [
  {
    name: "matching color",
    cardPlayed: { color: "red", value: "5" },
  },
  {
    name: "matching value",
    cardPlayed: { color: "blue", value: "3" },
  },
];

for (const { name, cardPlayed } of numberCardTestCases) {
  test(`Playing a number card with ${name} reduces hand size and advances the turn`, async (t) => {
    // Arrange
    const expectedHandOne = [
      { color: "blue", value: "2" },
      { color: "green", value: "7" },
      cardPlayed,
      { color: "yellow", value: "4" },
      { color: "red", value: "1" },
      { color: "blue", value: "8" },
      { color: "green", value: "9" },
    ];

    const expectedHandTwo = [
      { color: "blue", value: "6" },
      { color: "green", value: "3" },
      { color: "yellow", value: "8" },
      { color: "red", value: "2" },
      { color: "blue", value: "9" },
      { color: "yellow", value: "5" },
      { color: "green", value: "4" },
    ];

    const initialDiscardCard = {
      color: "red",
      value: "3",
    };

    const drawOrder = [
      ...alternateArrays(expectedHandOne, expectedHandTwo),
      initialDiscardCard,
    ];

    const { clients } = await createTestContext(t, 2, {
      shuffleInitialDeck: (deck) => arrangeDeck(deck, drawOrder),
    });

    const [clientOneSocket, clientTwoSocket] = clients;
    const roomId = "room-1";

    const { room, handOne, handTwo } = await startGame(
      clientOneSocket,
      clientTwoSocket,
      roomId,
    );

    assert.deepEqual(handOne.playerHand, expectedHandOne);
    assert.deepEqual(handTwo.playerHand, expectedHandTwo);
    assert.deepEqual(room.topDiscardCard, initialDiscardCard);
    assert.equal(room.currentTurn, clientOneSocket.id);

    assert.equal(
      room.playerCardCounts[clientOneSocket.id],
      expectedHandOne.length,
    );

    assert.equal(
      room.playerCardCounts[clientTwoSocket.id],
      expectedHandTwo.length,
    );

    // Act
    const sharedResponseOne = waitForEvent(clientOneSocket, "room_update");
    const sharedResponseTwo = waitForEvent(clientTwoSocket, "room_update");
    const privateResponseOne = waitForEvent(clientOneSocket, "hand_update");

    clientOneSocket.emit("play_card", {
      roomId,
      cardPlayed,
    });

    const [updatedRoomOne, updatedRoomTwo, updatedHand] = await Promise.all([
      sharedResponseOne,
      sharedResponseTwo,
      privateResponseOne,
    ]);

    // Assert

    // Updated shared state
    assert.deepEqual(updatedRoomOne, updatedRoomTwo);
    assert.equal(updatedRoomOne.roomId, roomId);
    assert.deepEqual(updatedRoomOne.playerList, [
      clientOneSocket.id,
      clientTwoSocket.id,
    ]);
    assert.equal(updatedRoomOne.gameStatus, "in_progress");
    assert.equal(updatedRoomOne.currentTurn, clientTwoSocket.id);
    assert.equal(
      updatedRoomOne.playerCardCounts[clientOneSocket.id],
      room.playerCardCounts[clientOneSocket.id] - 1,
    );

    assert.equal(
      updatedRoomOne.playerCardCounts[clientTwoSocket.id],
      room.playerCardCounts[clientTwoSocket.id],
    );
    assert.deepEqual(updatedRoomOne.topDiscardCard, cardPlayed);

    // Updated private state
    assert.equal(updatedHand.playerId, clientOneSocket.id);
    assert.equal(updatedHand.playerHand.length, handOne.playerHand.length - 1);

    const indexToRemove = expectedHandOne.findIndex(
      (card) =>
        card.color === cardPlayed.color && card.value === cardPlayed.value,
    );

    assert.notEqual(indexToRemove, -1);

    const expectedUpdatedHand = [
      ...expectedHandOne.slice(0, indexToRemove),
      ...expectedHandOne.slice(indexToRemove + 1),
    ];
    assert.deepEqual(updatedHand.playerHand, expectedUpdatedHand);

    assert.equal(
      updatedRoomOne.playerCardCounts[clientOneSocket.id],
      updatedHand.playerHand.length,
    );
  });
}

test("Playing a skip card skips the opponent's turn", async (t) => {
  // Arrange
  const cardPlayed = {
    color: "red",
    value: "skip",
  };
  const expectedHandOne = [
    { color: "blue", value: "2" },
    { color: "green", value: "7" },
    cardPlayed,
    { color: "yellow", value: "4" },
    { color: "red", value: "1" },
    { color: "blue", value: "8" },
    { color: "green", value: "9" },
  ];

  const expectedHandTwo = [
    { color: "blue", value: "6" },
    { color: "green", value: "3" },
    { color: "yellow", value: "8" },
    { color: "red", value: "2" },
    { color: "blue", value: "9" },
    { color: "yellow", value: "5" },
    { color: "green", value: "4" },
  ];

  const initialDiscardCard = {
    color: "red",
    value: "3",
  };

  const drawOrder = [
    ...alternateArrays(expectedHandOne, expectedHandTwo),
    initialDiscardCard,
  ];

  const { clients } = await createTestContext(t, 2, {
    shuffleInitialDeck: (deck) => arrangeDeck(deck, drawOrder),
  });

  const [clientOneSocket, clientTwoSocket] = clients;
  const roomId = "room-1";

  const { room, handOne, handTwo } = await startGame(
    clientOneSocket,
    clientTwoSocket,
    roomId,
  );

  // Initial state
  assert.deepEqual(handOne.playerHand, expectedHandOne);
  assert.deepEqual(handTwo.playerHand, expectedHandTwo);
  assert.deepEqual(room.topDiscardCard, initialDiscardCard);
  assert.equal(room.currentTurn, clientOneSocket.id);

  assert.equal(
    room.playerCardCounts[clientOneSocket.id],
    expectedHandOne.length,
  );

  assert.equal(
    room.playerCardCounts[clientTwoSocket.id],
    expectedHandTwo.length,
  );

  // Act
  const sharedResponseOne = waitForEvent(clientOneSocket, "room_update");
  const sharedResponseTwo = waitForEvent(clientTwoSocket, "room_update");
  const privateResponseOne = waitForEvent(clientOneSocket, "hand_update");

  clientOneSocket.emit("play_card", {
    roomId,
    cardPlayed,
  });

  const [updatedRoomOne, updatedRoomTwo, updatedHand] = await Promise.all([
    sharedResponseOne,
    sharedResponseTwo,
    privateResponseOne,
  ]);

  // Assert

  // Updated shared state
  assert.deepEqual(updatedRoomOne, updatedRoomTwo);
  assert.equal(updatedRoomOne.roomId, roomId);
  assert.deepEqual(updatedRoomOne.playerList, [
    clientOneSocket.id,
    clientTwoSocket.id,
  ]);
  assert.equal(updatedRoomOne.gameStatus, "in_progress");
  assert.equal(updatedRoomOne.currentTurn, clientOneSocket.id);
  assert.equal(
    updatedRoomOne.playerCardCounts[clientOneSocket.id],
    room.playerCardCounts[clientOneSocket.id] - 1,
  );

  assert.equal(
    updatedRoomOne.playerCardCounts[clientTwoSocket.id],
    room.playerCardCounts[clientTwoSocket.id],
  );
  assert.deepEqual(updatedRoomOne.topDiscardCard, cardPlayed);

  // Updated private state
  assert.equal(updatedHand.playerId, clientOneSocket.id);
  assert.equal(updatedHand.playerHand.length, handOne.playerHand.length - 1);

  const indexToRemove = expectedHandOne.findIndex(
    (card) =>
      card.color === cardPlayed.color && card.value === cardPlayed.value,
  );

  assert.notEqual(indexToRemove, -1);

  const expectedUpdatedHand = [
    ...expectedHandOne.slice(0, indexToRemove),
    ...expectedHandOne.slice(indexToRemove + 1),
  ];
  assert.deepEqual(updatedHand.playerHand, expectedUpdatedHand);

  assert.equal(
    updatedRoomOne.playerCardCounts[clientOneSocket.id],
    updatedHand.playerHand.length,
  );
});

test("Playing a draw2 card makes the opponent draw two cards and skips their turn", async (t) => {
  // Arrange
  const cardPlayed = {
    color: "red",
    value: "draw2",
  };

  const expectedDrawnCards = [
    { color: "blue", value: "0" },
    { color: "yellow", value: "9" },
  ];

  const expectedHandOne = [
    { color: "blue", value: "2" },
    { color: "green", value: "7" },
    cardPlayed,
    { color: "yellow", value: "4" },
    { color: "red", value: "1" },
    { color: "blue", value: "8" },
    { color: "green", value: "9" },
  ];

  const expectedHandTwo = [
    { color: "blue", value: "6" },
    { color: "green", value: "3" },
    { color: "yellow", value: "8" },
    { color: "red", value: "2" },
    { color: "blue", value: "9" },
    { color: "yellow", value: "5" },
    { color: "green", value: "4" },
  ];

  const initialDiscardCard = {
    color: "red",
    value: "3",
  };

  const drawOrder = [
    ...alternateArrays(expectedHandOne, expectedHandTwo),
    initialDiscardCard,
    ...expectedDrawnCards,
  ];

  const { clients } = await createTestContext(t, 2, {
    shuffleInitialDeck: (deck) => arrangeDeck(deck, drawOrder),
  });

  const [clientOneSocket, clientTwoSocket] = clients;
  const roomId = "room-1";

  const { room, handOne, handTwo } = await startGame(
    clientOneSocket,
    clientTwoSocket,
    roomId,
  );

  // Initial state
  assert.deepEqual(handOne.playerHand, expectedHandOne);
  assert.deepEqual(handTwo.playerHand, expectedHandTwo);
  assert.deepEqual(room.topDiscardCard, initialDiscardCard);
  assert.equal(room.currentTurn, clientOneSocket.id);

  assert.equal(
    room.playerCardCounts[clientOneSocket.id],
    expectedHandOne.length,
  );

  assert.equal(
    room.playerCardCounts[clientTwoSocket.id],
    expectedHandTwo.length,
  );

  // Act
  const sharedResponseOne = waitForEvent(clientOneSocket, "room_update");
  const sharedResponseTwo = waitForEvent(clientTwoSocket, "room_update");
  const privateResponseOne = waitForEvent(clientOneSocket, "hand_update");
  const privateResponseTwo = waitForEvent(clientTwoSocket, "hand_update");

  clientOneSocket.emit("play_card", {
    roomId,
    cardPlayed,
  });

  const [updatedRoomOne, updatedRoomTwo, updatedHandOne, updatedHandTwo] =
    await Promise.all([
      sharedResponseOne,
      sharedResponseTwo,
      privateResponseOne,
      privateResponseTwo,
    ]);

  // Assert

  // Updated shared state
  assert.deepEqual(updatedRoomOne, updatedRoomTwo);
  assert.equal(updatedRoomOne.roomId, roomId);
  assert.deepEqual(updatedRoomOne.playerList, [
    clientOneSocket.id,
    clientTwoSocket.id,
  ]);
  assert.equal(updatedRoomOne.gameStatus, "in_progress");
  assert.equal(updatedRoomOne.currentTurn, clientOneSocket.id);
  assert.equal(
    updatedRoomOne.playerCardCounts[clientOneSocket.id],
    room.playerCardCounts[clientOneSocket.id] - 1,
  );

  assert.equal(
    updatedRoomOne.playerCardCounts[clientTwoSocket.id],
    room.playerCardCounts[clientTwoSocket.id] + 2,
  );
  assert.deepEqual(updatedRoomOne.topDiscardCard, cardPlayed);

  // Player 1's private state
  assert.equal(updatedHandOne.playerId, clientOneSocket.id);
  assert.equal(updatedHandOne.playerHand.length, handOne.playerHand.length - 1);

  const indexToRemove = expectedHandOne.findIndex(
    (card) =>
      card.color === cardPlayed.color && card.value === cardPlayed.value,
  );

  assert.notEqual(indexToRemove, -1);

  const expectedUpdatedHandOne = [
    ...expectedHandOne.slice(0, indexToRemove),
    ...expectedHandOne.slice(indexToRemove + 1),
  ];
  assert.deepEqual(updatedHandOne.playerHand, expectedUpdatedHandOne);

  assert.equal(
    updatedRoomOne.playerCardCounts[clientOneSocket.id],
    updatedHandOne.playerHand.length,
  );

  // Player 2's private state
  assert.equal(updatedHandTwo.playerId, clientTwoSocket.id);
  assert.equal(updatedHandTwo.playerHand.length, handTwo.playerHand.length + 2);
  assert.ok(Array.isArray(updatedHandTwo.drawnCards));
  assert.equal(updatedHandTwo.drawnCards.length, 2);
  assert.deepEqual(updatedHandTwo.drawnCards, expectedDrawnCards);

  const expectedUpdatedHandTwo = [...expectedHandTwo, ...expectedDrawnCards];
  assert.deepEqual(updatedHandTwo.playerHand, expectedUpdatedHandTwo);
  assert.equal(
    updatedRoomOne.playerCardCounts[clientTwoSocket.id],
    updatedHandTwo.playerHand.length,
  );
});

test("Playing a wild card changes the active color and advances the turn", async (t) => {
  // Arrange
  const cardPlayed = {
    color: "wild",
    value: "wild",
  };

  const chosenColor = "green";

  const expectedDiscardCard = {
    color: chosenColor,
    value: "wild",
    originalColor: "wild",
  };

  const expectedHandOne = [
    { color: "blue", value: "2" },
    { color: "green", value: "7" },
    cardPlayed,
    { color: "yellow", value: "4" },
    { color: "red", value: "1" },
    { color: "blue", value: "8" },
    { color: "green", value: "9" },
  ];

  const expectedHandTwo = [
    { color: "blue", value: "6" },
    { color: "green", value: "3" },
    { color: "yellow", value: "8" },
    { color: "red", value: "2" },
    { color: "blue", value: "9" },
    { color: "yellow", value: "5" },
    { color: "green", value: "4" },
  ];

  const initialDiscardCard = {
    color: "red",
    value: "3",
  };

  const drawOrder = [
    ...alternateArrays(expectedHandOne, expectedHandTwo),
    initialDiscardCard,
  ];

  const { clients } = await createTestContext(t, 2, {
    shuffleInitialDeck: (deck) => arrangeDeck(deck, drawOrder),
  });

  const [clientOneSocket, clientTwoSocket] = clients;
  const roomId = "room-1";

  const { room, handOne, handTwo } = await startGame(
    clientOneSocket,
    clientTwoSocket,
    roomId,
  );

  // Initial state
  assert.deepEqual(handOne.playerHand, expectedHandOne);
  assert.deepEqual(handTwo.playerHand, expectedHandTwo);
  assert.deepEqual(room.topDiscardCard, initialDiscardCard);
  assert.equal(room.currentTurn, clientOneSocket.id);

  assert.equal(
    room.playerCardCounts[clientOneSocket.id],
    expectedHandOne.length,
  );

  assert.equal(
    room.playerCardCounts[clientTwoSocket.id],
    expectedHandTwo.length,
  );

  // Act
  const sharedResponseOne = waitForEvent(clientOneSocket, "room_update");
  const sharedResponseTwo = waitForEvent(clientTwoSocket, "room_update");
  const privateResponseOne = waitForEvent(clientOneSocket, "hand_update");

  clientOneSocket.emit("play_card", {
    roomId,
    cardPlayed,
    chosenColor,
  });

  const [updatedRoomOne, updatedRoomTwo, updatedHand] = await Promise.all([
    sharedResponseOne,
    sharedResponseTwo,
    privateResponseOne,
  ]);

  // Assert

  // Updated shared state
  assert.deepEqual(updatedRoomOne, updatedRoomTwo);
  assert.equal(updatedRoomOne.roomId, roomId);
  assert.deepEqual(updatedRoomOne.playerList, [
    clientOneSocket.id,
    clientTwoSocket.id,
  ]);
  assert.equal(updatedRoomOne.gameStatus, "in_progress");
  assert.equal(updatedRoomOne.currentTurn, clientTwoSocket.id);
  assert.equal(
    updatedRoomOne.playerCardCounts[clientOneSocket.id],
    room.playerCardCounts[clientOneSocket.id] - 1,
  );

  assert.equal(
    updatedRoomOne.playerCardCounts[clientTwoSocket.id],
    room.playerCardCounts[clientTwoSocket.id],
  );

  assert.deepEqual(updatedRoomOne.topDiscardCard, expectedDiscardCard);

  // Updated private state
  assert.equal(updatedHand.playerId, clientOneSocket.id);
  assert.equal(updatedHand.playerHand.length, handOne.playerHand.length - 1);

  const indexToRemove = expectedHandOne.findIndex(
    (card) =>
      card.color === cardPlayed.color && card.value === cardPlayed.value,
  );

  assert.notEqual(indexToRemove, -1);

  const expectedUpdatedHand = [
    ...expectedHandOne.slice(0, indexToRemove),
    ...expectedHandOne.slice(indexToRemove + 1),
  ];
  assert.deepEqual(updatedHand.playerHand, expectedUpdatedHand);

  assert.equal(
    updatedRoomOne.playerCardCounts[clientOneSocket.id],
    updatedHand.playerHand.length,
  );
});
