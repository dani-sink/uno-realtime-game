const { test } = require("node:test");
const assert = require("node:assert/strict");

const {
  createDeterministicTestContext,
  startGame,
  performGameplayAction,
  createTestContext,
} = require("../helpers/fixtures");

const { createDefaultGameData } = require("../helpers/game-data");

const {
  assertInitialGameState,
  assertNumberCardRecovery,
  assertDrawCardRecovery,
  assertActionRejected,
} = require("../helpers/assertions");

const { arrangeDeck, alternateArrays } = require("../helpers/deck");

const { collectSocketEvents, waitForEvent } = require("../helpers/socket");

async function drawCardsSequentially({
  roomId,
  room,
  handOne,
  handTwo,
  clientOneSocket,
  clientTwoSocket,
  numberOfDraws,
}) {
  const clients = [clientOneSocket, clientTwoSocket];

  const currentHands = [handOne, handTwo];

  let currentRoom = room;

  let actingPlayerIndex = clients.findIndex(
    (socket) => socket.id === room.currentTurn,
  );

  assert.notEqual(actingPlayerIndex, -1);

  for (let i = 0; i < numberOfDraws; ++i) {
    const otherPlayerIndex = 1 - actingPlayerIndex;

    const actingSocket = clients[actingPlayerIndex];
    const otherSocket = clients[otherPlayerIndex];

    const { actingRoom, otherRoom, updatedHand } = await performGameplayAction({
      actingSocket,
      otherSocket,
      action: "draw_card",
      payload: {
        roomId,
      },
    });

    // Verify the resulting state
    assert.deepEqual(actingRoom, otherRoom);
    assert.equal(actingRoom.roomId, currentRoom.roomId);
    assert.deepEqual(actingRoom.playerList, currentRoom.playerList);
    assert.equal(actingRoom.gameStatus, "in_progress");
    assert.equal(actingRoom.currentTurn, otherSocket.id);
    assert.deepEqual(actingRoom.topDiscardCard, currentRoom.topDiscardCard);
    assert.equal(
      actingRoom.playerCardCounts[actingSocket.id],
      currentRoom.playerCardCounts[actingSocket.id] + 1,
    );
    assert.equal(
      actingRoom.playerCardCounts[otherSocket.id],
      currentRoom.playerCardCounts[otherSocket.id],
    );
    assert.equal(updatedHand.playerId, actingSocket.id);

    assert.ok(Array.isArray(updatedHand.drawnCards));
    assert.equal(updatedHand.drawnCards.length, 1);

    const drawnCard = updatedHand.drawnCards[0];

    assert.ok(drawnCard && typeof drawnCard === "object");
    assert.equal(typeof drawnCard.color, "string");
    assert.equal(typeof drawnCard.value, "string");

    assert.deepEqual(updatedHand.playerHand, [
      ...currentHands[actingPlayerIndex].playerHand,
      drawnCard,
    ]);

    assert.equal(
      actingRoom.playerCardCounts[actingSocket.id],
      updatedHand.playerHand.length,
    );

    assert.equal(
      actingRoom.playerCardCounts[otherSocket.id],
      currentHands[otherPlayerIndex].playerHand.length,
    );

    currentRoom = actingRoom;
    currentHands[actingPlayerIndex] = updatedHand;
    actingPlayerIndex = otherPlayerIndex;
  }

  return {
    room: currentRoom,
    handOne: currentHands[0],
    handTwo: currentHands[1],
  };
}

test("Drawing from an exhausted deck recycles discarded cards while preserving the top discard", async (t) => {
  const gameData = createDefaultGameData();

  const totalDeckSize = 96;
  const cardToPlay = { color: "red", value: "5" };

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
      cardPlayed: cardToPlay,
    },
  });

  // Assert — Successful number card play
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
    validPlayCard: cardToPlay,
  });

  const initialDrawPileSize =
    totalDeckSize -
    (gameData.expectedHandOne.length + gameData.expectedHandTwo.length + 1);

  assert.equal(initialDrawPileSize, 81);

  // Act — Exhaust the initial draw pile
  const {
    room: exhaustedRoom,
    handOne: exhaustedHandOne,
    handTwo: exhaustedHandTwo,
  } = await drawCardsSequentially({
    roomId,
    room: updatedRoomOne,
    handOne: updatedHand,
    handTwo,
    clientOneSocket,
    clientTwoSocket,
    numberOfDraws: initialDrawPileSize,
  });

  assert.equal(exhaustedRoom.roomId, roomId);
  assert.deepEqual(exhaustedRoom.playerList, [
    clientOneSocket.id,
    clientTwoSocket.id,
  ]);
  assert.equal(exhaustedRoom.gameStatus, "in_progress");
  assert.equal(exhaustedRoom.currentTurn, clientOneSocket.id);
  assert.deepEqual(exhaustedRoom.topDiscardCard, cardToPlay);

  const playerOneCardCount =
    updatedHand.playerHand.length + Math.floor(initialDrawPileSize / 2);

  const playerTwoCardCount =
    handTwo.playerHand.length + Math.ceil(initialDrawPileSize / 2);

  assert.equal(exhaustedHandOne.playerHand.length, playerOneCardCount);
  assert.equal(exhaustedHandTwo.playerHand.length, playerTwoCardCount);
  assert.equal(exhaustedHandOne.playerId, clientOneSocket.id);
  assert.equal(exhaustedHandTwo.playerId, clientTwoSocket.id);
  assert.equal(
    exhaustedRoom.playerCardCounts[clientOneSocket.id],
    exhaustedHandOne.playerHand.length,
  );
  assert.equal(
    exhaustedRoom.playerCardCounts[clientTwoSocket.id],
    exhaustedHandTwo.playerHand.length,
  );
  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);

  const {
    actingRoom: recycledRoomOne,
    otherRoom: recycledRoomTwo,
    updatedHand: recycledHandOne,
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
    room: exhaustedRoom,
    handOne: exhaustedHandOne,
    updatedRoomOne: recycledRoomOne,
    updatedRoomTwo: recycledRoomTwo,
    updatedHand: recycledHandOne,
    clientOneSocket,
    clientTwoSocket,
    expectedHandOne: exhaustedHandOne.playerHand,
    initialDiscardCard: cardToPlay,
    expectedDrawnCard: gameData.initialDiscardCard,
  });

  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);
});

test("Rejects drawing from an exhausted deck when no cards can be recycled", async (t) => {
  const gameData = createDefaultGameData();

  const totalDeckSize = 96;

  const cardToPlay = {
    color: "red",
    value: "2",
  };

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

  const initialDrawPileSize =
    totalDeckSize -
    (gameData.expectedHandOne.length + gameData.expectedHandTwo.length + 1);

  assert.equal(initialDrawPileSize, 81);

  // Act — Exhaust the initial draw pile
  const {
    room: exhaustedRoom,
    handOne: exhaustedHandOne,
    handTwo: exhaustedHandTwo,
  } = await drawCardsSequentially({
    roomId,
    room,
    handOne,
    handTwo,
    clientOneSocket,
    clientTwoSocket,
    numberOfDraws: initialDrawPileSize,
  });

  assert.equal(exhaustedRoom.roomId, roomId);
  assert.deepEqual(exhaustedRoom.playerList, [
    clientOneSocket.id,
    clientTwoSocket.id,
  ]);
  assert.equal(exhaustedRoom.gameStatus, "in_progress");
  assert.equal(exhaustedRoom.currentTurn, clientTwoSocket.id);
  assert.deepEqual(exhaustedRoom.topDiscardCard, gameData.initialDiscardCard);

  const playerOneCardCount =
    handOne.playerHand.length + Math.ceil(initialDrawPileSize / 2);

  const playerTwoCardCount =
    handTwo.playerHand.length + Math.floor(initialDrawPileSize / 2);

  assert.equal(exhaustedHandOne.playerHand.length, playerOneCardCount);
  assert.equal(exhaustedHandTwo.playerHand.length, playerTwoCardCount);
  assert.equal(exhaustedHandOne.playerId, clientOneSocket.id);
  assert.equal(exhaustedHandTwo.playerId, clientTwoSocket.id);
  assert.equal(
    exhaustedRoom.playerCardCounts[clientOneSocket.id],
    exhaustedHandOne.playerHand.length,
  );
  assert.equal(
    exhaustedRoom.playerCardCounts[clientTwoSocket.id],
    exhaustedHandTwo.playerHand.length,
  );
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
    clientSocket: clientTwoSocket,
    action: "draw_card",
    payload: {
      roomId,
    },
    expectedMessage: "Deck is empty and cannot be reshuffled",
  });

  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);

  // Act — Player 2 plays a valid card after rejection
  const {
    actingRoom: roomAfterPlayTwo,
    otherRoom: roomAfterPlayOne,
    updatedHand: handAfterPlayTwo,
  } = await performGameplayAction({
    actingSocket: clientTwoSocket,
    otherSocket: clientOneSocket,
    action: "play_card",
    payload: {
      roomId,
      cardPlayed: cardToPlay,
    },
  });

  assert.deepEqual(roomAfterPlayOne, roomAfterPlayTwo);
  assert.equal(roomAfterPlayOne.roomId, roomId);
  assert.deepEqual(roomAfterPlayOne.playerList, [
    clientOneSocket.id,
    clientTwoSocket.id,
  ]);
  assert.equal(roomAfterPlayOne.gameStatus, "in_progress");
  assert.equal(roomAfterPlayOne.currentTurn, clientOneSocket.id);
  assert.equal(
    roomAfterPlayOne.playerCardCounts[clientOneSocket.id],
    playerOneCardCount,
  );
  assert.equal(
    roomAfterPlayOne.playerCardCounts[clientTwoSocket.id],
    playerTwoCardCount - 1,
  );
  assert.deepEqual(roomAfterPlayOne.topDiscardCard, cardToPlay);
  assert.equal(handAfterPlayTwo.playerId, clientTwoSocket.id);

  const indexToRemove = exhaustedHandTwo.playerHand.findIndex(
    (card) =>
      card.color === cardToPlay.color && card.value === cardToPlay.value,
  );

  assert.notEqual(indexToRemove, -1);

  const expectedRemainingHandTwo = [
    ...exhaustedHandTwo.playerHand.slice(0, indexToRemove),
    ...exhaustedHandTwo.playerHand.slice(indexToRemove + 1),
  ];

  assert.deepEqual(handAfterPlayTwo.playerHand, expectedRemainingHandTwo);
  assert.equal(
    roomAfterPlayOne.playerCardCounts[clientTwoSocket.id],
    handAfterPlayTwo.playerHand.length,
  );

  const {
    actingRoom: roomAfterDrawOne,
    otherRoom: roomAfterDrawTwo,
    updatedHand: handAfterDrawOne,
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
    room: roomAfterPlayOne,
    handOne: exhaustedHandOne,
    updatedRoomOne: roomAfterDrawOne,
    updatedRoomTwo: roomAfterDrawTwo,
    updatedHand: handAfterDrawOne,
    clientOneSocket,
    clientTwoSocket,
    expectedHandOne: exhaustedHandOne.playerHand,
    initialDiscardCard: cardToPlay,
    expectedDrawnCard: gameData.initialDiscardCard,
  });

  const finalPlayerOneHandSize = exhaustedHandOne.playerHand.length + 1;
  const finalPlayerTwoHandSize = exhaustedHandTwo.playerHand.length - 1;

  assert.deepEqual(roomAfterDrawOne, roomAfterDrawTwo);
  assert.equal(
    roomAfterDrawOne.playerCardCounts[clientOneSocket.id],
    finalPlayerOneHandSize,
  );
  assert.equal(
    roomAfterDrawOne.playerCardCounts[clientTwoSocket.id],
    finalPlayerTwoHandSize,
  );
  assert.deepEqual(roomAfterDrawOne.topDiscardCard, cardToPlay);
  assert.equal(roomAfterDrawOne.currentTurn, clientTwoSocket.id);
  assert.equal(roomAfterDrawOne.gameStatus, "in_progress");
  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);

  const expectedError = {
    action: "draw_card",
    message: "Deck is empty and cannot be reshuffled",
  };

  const expectedEventsPlayerOne = {
    room_update: [roomAfterPlayOne, roomAfterDrawOne],
    hand_update: [handAfterDrawOne],
    game_end: [],
    action_error: [],
  };

  const expectedEventsPlayerTwo = {
    room_update: [roomAfterPlayTwo, roomAfterDrawTwo],
    hand_update: [handAfterPlayTwo],
    game_end: [],
    action_error: [expectedError],
  };

  assert.deepEqual(eventsOne, expectedEventsPlayerOne);
  assert.deepEqual(eventsTwo, expectedEventsPlayerTwo);
});

test("Playing draw2 with one remaining card recycles discards without losing the existing card", async (t) => {
  const gameData = createDefaultGameData();

  const cardToPlay = {
    color: "red",
    value: "5",
  };

  const drawTwoCard = {
    color: "red",
    value: "draw2",
  };

  const expectedLastDeckCard = {
    color: "blue",
    value: "0",
  };

  gameData.expectedHandTwo[3] = { ...drawTwoCard };

  const drawOrder = [
    ...alternateArrays(gameData.expectedHandOne, gameData.expectedHandTwo),
    gameData.initialDiscardCard,
  ];

  const shuffle = (deck) => {
    const deckCopy = arrangeDeck(deck, drawOrder);

    const indexToRemove = deckCopy.findIndex(
      (card) =>
        card.color === expectedLastDeckCard.color &&
        card.value === expectedLastDeckCard.value,
    );

    assert.notEqual(indexToRemove, -1);

    assert.ok(indexToRemove < deckCopy.length - drawOrder.length);

    const [removedCard] = deckCopy.splice(indexToRemove, 1);
    deckCopy.unshift(removedCard);

    assert.equal(deckCopy.length, deck.length);
    assert.deepEqual(deckCopy[0], expectedLastDeckCard);

    return deckCopy;
  };

  const { clients } = await createTestContext(t, 2, {
    shuffleInitialDeck: shuffle,
  });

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
      cardPlayed: cardToPlay,
    },
  });

  // Assert — Successful number card play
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
    validPlayCard: cardToPlay,
  });

  const totalDeckSize = 96;

  const initialDrawPileSize =
    totalDeckSize -
    (gameData.expectedHandOne.length + gameData.expectedHandTwo.length + 1);

  const numberOfDraws = initialDrawPileSize - 1;

  assert.equal(numberOfDraws, 80);

  // Act — Draw all but one card
  const {
    room: nearExhaustedRoom,
    handOne: nearExhaustedHandOne,
    handTwo: nearExhaustedHandTwo,
  } = await drawCardsSequentially({
    roomId,
    room: updatedRoomOne,
    handOne: updatedHand,
    handTwo,
    clientOneSocket,
    clientTwoSocket,
    numberOfDraws,
  });

  assert.equal(nearExhaustedRoom.roomId, roomId);
  assert.deepEqual(nearExhaustedRoom.playerList, [
    clientOneSocket.id,
    clientTwoSocket.id,
  ]);
  assert.equal(nearExhaustedRoom.gameStatus, "in_progress");
  assert.deepEqual(nearExhaustedRoom.topDiscardCard, cardToPlay);
  assert.equal(nearExhaustedRoom.currentTurn, clientTwoSocket.id);

  const playerOneCardCount =
    updatedHand.playerHand.length + Math.floor(numberOfDraws / 2);

  const playerTwoCardCount =
    handTwo.playerHand.length + Math.floor(numberOfDraws / 2);

  assert.equal(nearExhaustedHandOne.playerHand.length, playerOneCardCount);
  assert.equal(nearExhaustedHandTwo.playerHand.length, playerTwoCardCount);
  assert.equal(nearExhaustedHandOne.playerId, clientOneSocket.id);
  assert.equal(nearExhaustedHandTwo.playerId, clientTwoSocket.id);
  assert.equal(
    nearExhaustedRoom.playerCardCounts[clientOneSocket.id],
    nearExhaustedHandOne.playerHand.length,
  );
  assert.equal(
    nearExhaustedRoom.playerCardCounts[clientTwoSocket.id],
    nearExhaustedHandTwo.playerHand.length,
  );

  const playerOneHasBlueZero = nearExhaustedHandOne.playerHand.some(
    (card) =>
      card.color === expectedLastDeckCard.color &&
      card.value === expectedLastDeckCard.value,
  );

  const playerTwoHasBlueZero = nearExhaustedHandTwo.playerHand.some(
    (card) =>
      card.color === expectedLastDeckCard.color &&
      card.value === expectedLastDeckCard.value,
  );

  assert.equal(playerOneHasBlueZero, false);
  assert.equal(playerTwoHasBlueZero, false);

  const playerTwoHasRedDraw = nearExhaustedHandTwo.playerHand.some(
    (card) =>
      card.color === drawTwoCard.color && card.value === drawTwoCard.value,
  );

  assert.equal(playerTwoHasRedDraw, true);

  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);

  const penaltyHandResponse = waitForEvent(clientOneSocket, "hand_update");

  const errorEvents = collectSocketEvents(t, clientTwoSocket, ["action_error"]);

  const [actionResult, penaltyHand] = await Promise.all([
    performGameplayAction({
      actingSocket: clientTwoSocket,
      otherSocket: clientOneSocket,
      action: "play_card",
      payload: {
        roomId,
        cardPlayed: drawTwoCard,
      },
    }),
    penaltyHandResponse,
  ]).catch((error) => {
    assert.deepEqual(
      errorEvents.action_error,
      [],
      "Draw2 should succeed when two penalty cards are available",
    );

    throw error;
  });

  const {
    actingRoom: roomAfterPlayTwo,
    otherRoom: roomAfterPlayOne,
    updatedHand: handAfterPlay,
  } = actionResult;

  assert.deepEqual(roomAfterPlayOne, roomAfterPlayTwo);
  assert.equal(roomAfterPlayOne.roomId, roomId);
  assert.deepEqual(roomAfterPlayOne.playerList, [
    clientOneSocket.id,
    clientTwoSocket.id,
  ]);
  assert.equal(roomAfterPlayOne.gameStatus, "in_progress");
  assert.equal(roomAfterPlayOne.currentTurn, clientTwoSocket.id);
  assert.equal(
    roomAfterPlayOne.playerCardCounts[clientOneSocket.id],
    playerOneCardCount + 2,
  );
  assert.equal(
    roomAfterPlayOne.playerCardCounts[clientTwoSocket.id],
    playerTwoCardCount - 1,
  );
  assert.deepEqual(roomAfterPlayOne.topDiscardCard, drawTwoCard);

  // Player 1
  assert.equal(penaltyHand.playerId, clientOneSocket.id);

  const expectedPenaltyCards = [
    expectedLastDeckCard,
    gameData.initialDiscardCard,
  ];

  const compareCards = (a, b) =>
    a.color.localeCompare(b.color) || a.value.localeCompare(b.value);

  assert.ok(Array.isArray(penaltyHand.drawnCards));
  assert.equal(penaltyHand.drawnCards.length, 2);

  assert.deepEqual(
    [...penaltyHand.drawnCards].sort(compareCards),
    [...expectedPenaltyCards].sort(compareCards),
  );

  const expectedRemainingHandOne = [
    ...nearExhaustedHandOne.playerHand,
    ...penaltyHand.drawnCards,
  ];

  assert.deepEqual(penaltyHand.playerHand, expectedRemainingHandOne);

  assert.equal(
    roomAfterPlayOne.playerCardCounts[clientOneSocket.id],
    penaltyHand.playerHand.length,
  );

  // Player 2
  assert.equal(handAfterPlay.playerId, clientTwoSocket.id);
  const indexToRemove = nearExhaustedHandTwo.playerHand.findIndex(
    (card) =>
      card.color === drawTwoCard.color && card.value === drawTwoCard.value,
  );

  assert.notEqual(indexToRemove, -1);

  const removedCard = nearExhaustedHandTwo.playerHand[indexToRemove];

  const expectedRemainingHandTwo = [
    ...nearExhaustedHandTwo.playerHand.slice(0, indexToRemove),
    ...nearExhaustedHandTwo.playerHand.slice(indexToRemove + 1),
  ];

  assert.deepEqual(removedCard, drawTwoCard);
  assert.deepEqual(handAfterPlay.playerHand, expectedRemainingHandTwo);
  assert.equal(
    roomAfterPlayOne.playerCardCounts[clientTwoSocket.id],
    handAfterPlay.playerHand.length,
  );

  assert.deepEqual(errorEvents.action_error, []);
  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);
});

test("Rejects draw2 when insufficient cards are available without mutating the deck or discard pile", async (t) => {
  const gameData = createDefaultGameData();

  const cardToPlay = {
    color: "red",
    value: "5",
  };

  const drawTwoCard = {
    color: "red",
    value: "draw2",
  };

  const recoveryCard = {
    color: "red",
    value: "1",
  };

  const totalDeckSize = 96;

  gameData.expectedHandOne[1] = { ...drawTwoCard };

  const { clients } = await createDeterministicTestContext(t, gameData, [], {
    shuffleRecycledDeck: (deck) => [...deck],
  });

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
      cardPlayed: cardToPlay,
    },
  });

  // Assert — Successful number card play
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
    validPlayCard: cardToPlay,
  });

  const initialDrawPileSize =
    totalDeckSize -
    (gameData.expectedHandOne.length + gameData.expectedHandTwo.length + 1);

  assert.equal(initialDrawPileSize, 81);

  // Act — Exhaust the initial draw pile
  const {
    room: exhaustedRoom,
    handOne: exhaustedHandOne,
    handTwo: exhaustedHandTwo,
  } = await drawCardsSequentially({
    roomId,
    room: updatedRoomOne,
    handOne: updatedHand,
    handTwo,
    clientOneSocket,
    clientTwoSocket,
    numberOfDraws: initialDrawPileSize,
  });

  assert.equal(exhaustedRoom.roomId, roomId);
  assert.deepEqual(exhaustedRoom.playerList, [
    clientOneSocket.id,
    clientTwoSocket.id,
  ]);
  assert.equal(exhaustedRoom.gameStatus, "in_progress");
  assert.equal(exhaustedRoom.currentTurn, clientOneSocket.id);
  assert.deepEqual(exhaustedRoom.topDiscardCard, cardToPlay);

  const playerOneCardCount =
    updatedHand.playerHand.length + Math.floor(initialDrawPileSize / 2);

  const playerTwoCardCount =
    handTwo.playerHand.length + Math.ceil(initialDrawPileSize / 2);

  assert.equal(exhaustedHandOne.playerHand.length, playerOneCardCount);
  assert.equal(exhaustedHandTwo.playerHand.length, playerTwoCardCount);
  assert.equal(exhaustedHandOne.playerId, clientOneSocket.id);
  assert.equal(exhaustedHandTwo.playerId, clientTwoSocket.id);
  assert.equal(
    exhaustedRoom.playerCardCounts[clientOneSocket.id],
    exhaustedHandOne.playerHand.length,
  );

  const playerOneHasDrawTwoCard = exhaustedHandOne.playerHand.some(
    (card) =>
      card.color === drawTwoCard.color && card.value === drawTwoCard.value,
  );

  const playerOneHasRecoveryCard = exhaustedHandOne.playerHand.some(
    (card) =>
      card.color === recoveryCard.color && card.value === recoveryCard.value,
  );

  assert.equal(playerOneHasDrawTwoCard, true);
  assert.equal(playerOneHasRecoveryCard, true);

  assert.equal(
    exhaustedRoom.playerCardCounts[clientTwoSocket.id],
    exhaustedHandTwo.playerHand.length,
  );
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
    action: "play_card",
    payload: {
      roomId,
      cardPlayed: drawTwoCard,
    },
    expectedMessage: "Not enough cards left in the deck for draw2.",
  });

  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);

  const {
    actingRoom: roomAfterRecoveryCardOne,
    otherRoom: roomAfterRecoveryCardTwo,
    updatedHand: handAfterRecoveryCard,
  } = await performGameplayAction({
    actingSocket: clientOneSocket,
    otherSocket: clientTwoSocket,
    action: "play_card",
    payload: {
      roomId,
      cardPlayed: recoveryCard,
    },
  });

  // Assert — Successful number card play
  assertNumberCardRecovery({
    roomId,
    room: exhaustedRoom,
    handOne: exhaustedHandOne,
    updatedRoomOne: roomAfterRecoveryCardOne,
    updatedRoomTwo: roomAfterRecoveryCardTwo,
    updatedHand: handAfterRecoveryCard,
    clientOneSocket,
    clientTwoSocket,
    expectedHandOne: exhaustedHandOne.playerHand,
    validPlayCard: recoveryCard,
  });

  const {
    actingRoom: roomAfterDrawTwo,
    otherRoom: roomAfterDrawOne,
    updatedHand: handAfterDrawTwo,
  } = await performGameplayAction({
    actingSocket: clientTwoSocket,
    otherSocket: clientOneSocket,
    action: "draw_card",
    payload: {
      roomId,
    },
  });

  assert.deepEqual(roomAfterDrawOne, roomAfterDrawTwo);
  assert.equal(
    roomAfterDrawOne.playerCardCounts[clientOneSocket.id],
    roomAfterRecoveryCardOne.playerCardCounts[clientOneSocket.id],
  );
  assert.equal(
    roomAfterDrawOne.playerCardCounts[clientTwoSocket.id],
    roomAfterRecoveryCardOne.playerCardCounts[clientTwoSocket.id] + 1,
  );

  assert.deepEqual(roomAfterDrawOne.topDiscardCard, recoveryCard);
  assert.equal(roomAfterDrawOne.currentTurn, clientOneSocket.id);
  assert.equal(roomAfterDrawOne.gameStatus, "in_progress");
  assert.equal(handAfterDrawTwo.playerId, clientTwoSocket.id);

  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);

  assert.equal(roomAfterDrawOne.roomId, roomId);

  assert.deepEqual(roomAfterDrawOne.playerList, exhaustedRoom.playerList);

  assert.equal(
    roomAfterDrawOne.playerCardCounts[clientTwoSocket.id],
    handAfterDrawTwo.playerHand.length,
  );

  const expectedError = {
    action: "play_card",
    message: "Not enough cards left in the deck for draw2.",
  };

  const expectedEventsPlayerOne = {
    room_update: [roomAfterRecoveryCardOne, roomAfterDrawOne],
    hand_update: [handAfterRecoveryCard],
    game_end: [],
    action_error: [expectedError],
  };

  const expectedEventsPlayerTwo = {
    room_update: [roomAfterRecoveryCardTwo, roomAfterDrawTwo],
    hand_update: [handAfterDrawTwo],
    game_end: [],
    action_error: [],
  };

  assert.deepEqual(eventsOne, expectedEventsPlayerOne);
  assert.deepEqual(eventsTwo, expectedEventsPlayerTwo);

  assert.deepEqual(handAfterDrawTwo.drawnCards, [cardToPlay]);

  assert.deepEqual(handAfterDrawTwo.playerHand, [
    ...exhaustedHandTwo.playerHand,
    cardToPlay,
  ]);
});

test("Playing draw2 from an exhausted deck recycles discarded cards and normalizes wild cards", async (t) => {
  const gameData = createDefaultGameData();
  // Arrange
  const wildCard = {
    color: "wild",
    value: "wild",
  };

  const chosenColor = "red";

  const expectedPlayedWild = {
    color: chosenColor,
    value: "wild",
    originalColor: "wild",
  };

  const numberCard = {
    color: "red",
    value: "2",
  };

  const drawTwoCard = {
    color: "red",
    value: "draw2",
  };

  const totalDeckSize = 96;

  gameData.expectedHandOne[1] = { ...wildCard };
  gameData.expectedHandTwo[0] = { ...drawTwoCard };

  const { clients } = await createDeterministicTestContext(t, gameData, [], {
    shuffleRecycledDeck: (deck) => [...deck],
  });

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

  const {
    actingRoom: roomAfterWildOne,
    otherRoom: roomAfterWildTwo,
    updatedHand: handAfterWild,
  } = await performGameplayAction({
    actingSocket: clientOneSocket,
    otherSocket: clientTwoSocket,
    action: "play_card",
    payload: {
      roomId,
      cardPlayed: wildCard,
      chosenColor,
    },
  });

  assert.deepEqual(roomAfterWildOne, roomAfterWildTwo);
  assert.equal(roomAfterWildOne.roomId, roomId);
  assert.deepEqual(roomAfterWildOne.playerList, [
    clientOneSocket.id,
    clientTwoSocket.id,
  ]);
  assert.equal(roomAfterWildOne.gameStatus, "in_progress");
  assert.equal(roomAfterWildOne.currentTurn, clientTwoSocket.id);
  assert.equal(
    roomAfterWildOne.playerCardCounts[clientOneSocket.id],
    gameData.expectedHandOne.length - 1,
  );
  assert.equal(
    roomAfterWildOne.playerCardCounts[clientTwoSocket.id],
    gameData.expectedHandTwo.length,
  );
  assert.deepEqual(roomAfterWildOne.topDiscardCard, expectedPlayedWild);
  assert.equal(handAfterWild.playerId, clientOneSocket.id);

  const wildCardIndex = gameData.expectedHandOne.findIndex(
    (card) => card.color === wildCard.color && card.value === wildCard.value,
  );

  assert.notEqual(wildCardIndex, -1);

  const expectedRemainingHandOne = [
    ...gameData.expectedHandOne.slice(0, wildCardIndex),
    ...gameData.expectedHandOne.slice(wildCardIndex + 1),
  ];

  assert.deepEqual(handAfterWild.playerHand, expectedRemainingHandOne);
  assert.equal(
    roomAfterWildOne.playerCardCounts[clientOneSocket.id],
    handAfterWild.playerHand.length,
  );

  const {
    actingRoom: roomAfterRedTwoTwo,
    otherRoom: roomAfterRedTwoOne,
    updatedHand: handAfterRedTwo,
  } = await performGameplayAction({
    actingSocket: clientTwoSocket,
    otherSocket: clientOneSocket,
    action: "play_card",
    payload: {
      roomId,
      cardPlayed: numberCard,
    },
  });

  assert.deepEqual(roomAfterRedTwoOne, roomAfterRedTwoTwo);
  assert.equal(roomAfterRedTwoOne.roomId, roomId);
  assert.deepEqual(roomAfterRedTwoOne.playerList, [
    clientOneSocket.id,
    clientTwoSocket.id,
  ]);
  assert.equal(roomAfterRedTwoOne.gameStatus, "in_progress");
  assert.equal(roomAfterRedTwoOne.currentTurn, clientOneSocket.id);
  assert.equal(
    roomAfterRedTwoOne.playerCardCounts[clientOneSocket.id],
    gameData.expectedHandOne.length - 1,
  );
  assert.equal(
    roomAfterRedTwoOne.playerCardCounts[clientTwoSocket.id],
    gameData.expectedHandTwo.length - 1,
  );
  assert.deepEqual(roomAfterRedTwoOne.topDiscardCard, numberCard);
  assert.equal(handAfterRedTwo.playerId, clientTwoSocket.id);

  const numberCardIndex = gameData.expectedHandTwo.findIndex(
    (card) =>
      card.color === numberCard.color && card.value === numberCard.value,
  );

  assert.notEqual(numberCardIndex, -1);

  const expectedRemainingHandTwo = [
    ...gameData.expectedHandTwo.slice(0, numberCardIndex),
    ...gameData.expectedHandTwo.slice(numberCardIndex + 1),
  ];

  assert.deepEqual(handAfterRedTwo.playerHand, expectedRemainingHandTwo);
  assert.equal(
    roomAfterRedTwoOne.playerCardCounts[clientTwoSocket.id],
    handAfterRedTwo.playerHand.length,
  );

  const initialDrawPileSize =
    totalDeckSize -
    (gameData.expectedHandOne.length + gameData.expectedHandTwo.length + 1);

  assert.equal(initialDrawPileSize, 81);

  const {
    room: exhaustedRoom,
    handOne: exhaustedHandOne,
    handTwo: exhaustedHandTwo,
  } = await drawCardsSequentially({
    roomId,
    room: roomAfterRedTwoOne,
    handOne: handAfterWild,
    handTwo: handAfterRedTwo,
    clientOneSocket,
    clientTwoSocket,
    numberOfDraws: initialDrawPileSize,
  });

  const playerOneCardCount =
    handAfterWild.playerHand.length + Math.ceil(initialDrawPileSize / 2);

  const playerTwoCardCount =
    handAfterRedTwo.playerHand.length + Math.floor(initialDrawPileSize / 2);

  assert.equal(exhaustedRoom.roomId, roomId);
  assert.deepEqual(exhaustedRoom.playerList, [
    clientOneSocket.id,
    clientTwoSocket.id,
  ]);
  assert.equal(exhaustedRoom.gameStatus, "in_progress");
  assert.equal(exhaustedRoom.currentTurn, clientTwoSocket.id);
  assert.deepEqual(exhaustedRoom.topDiscardCard, numberCard);

  assert.equal(exhaustedHandOne.playerHand.length, playerOneCardCount);
  assert.equal(exhaustedHandTwo.playerHand.length, playerTwoCardCount);
  assert.equal(exhaustedHandOne.playerId, clientOneSocket.id);
  assert.equal(exhaustedHandTwo.playerId, clientTwoSocket.id);
  assert.equal(
    exhaustedRoom.playerCardCounts[clientOneSocket.id],
    exhaustedHandOne.playerHand.length,
  );

  assert.equal(
    exhaustedRoom.playerCardCounts[clientTwoSocket.id],
    exhaustedHandTwo.playerHand.length,
  );

  const playerTwoHasDrawTwoCard = exhaustedHandTwo.playerHand.some(
    (card) =>
      card.color === drawTwoCard.color && card.value === drawTwoCard.value,
  );

  assert.equal(playerTwoHasDrawTwoCard, true);

  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);

  const penaltyHandResponse = waitForEvent(clientOneSocket, "hand_update");

  const [actionResult, penaltyHand] = await Promise.all([
    performGameplayAction({
      actingSocket: clientTwoSocket,
      otherSocket: clientOneSocket,
      action: "play_card",
      payload: {
        roomId,
        cardPlayed: drawTwoCard,
      },
    }),
    penaltyHandResponse,
  ]);

  const {
    actingRoom: roomAfterDrawTwoTwo,
    otherRoom: roomAfterDrawTwoOne,
    updatedHand: handAfterDrawTwo,
  } = actionResult;

  assert.deepEqual(roomAfterDrawTwoOne, roomAfterDrawTwoTwo);
  assert.equal(roomAfterDrawTwoOne.roomId, roomId);
  assert.deepEqual(roomAfterDrawTwoOne.playerList, [
    clientOneSocket.id,
    clientTwoSocket.id,
  ]);
  assert.equal(roomAfterDrawTwoOne.gameStatus, "in_progress");
  assert.equal(roomAfterDrawTwoOne.currentTurn, clientTwoSocket.id);
  assert.equal(
    roomAfterDrawTwoOne.playerCardCounts[clientOneSocket.id],
    playerOneCardCount + 2,
  );
  assert.equal(
    roomAfterDrawTwoOne.playerCardCounts[clientTwoSocket.id],
    playerTwoCardCount - 1,
  );
  assert.deepEqual(roomAfterDrawTwoOne.topDiscardCard, drawTwoCard);

  // Player 1

  const expectedPenaltyCards = [wildCard, gameData.initialDiscardCard];
  assert.equal(penaltyHand.playerId, clientOneSocket.id);

  assert.deepEqual(penaltyHand.drawnCards, expectedPenaltyCards);

  assert.deepEqual(penaltyHand.playerHand, [
    ...exhaustedHandOne.playerHand,
    ...expectedPenaltyCards,
  ]);

  assert.equal(
    roomAfterDrawTwoOne.playerCardCounts[clientOneSocket.id],
    penaltyHand.playerHand.length,
  );

  // Player 2
  const drawTwoIndex = exhaustedHandTwo.playerHand.findIndex(
    (card) =>
      card.color === drawTwoCard.color && card.value === drawTwoCard.value,
  );

  assert.notEqual(drawTwoIndex, -1);

  const removedCard = exhaustedHandTwo.playerHand[drawTwoIndex];

  const newExpectedRemainingHandTwo = [
    ...exhaustedHandTwo.playerHand.slice(0, drawTwoIndex),
    ...exhaustedHandTwo.playerHand.slice(drawTwoIndex + 1),
  ];

  assert.deepEqual(removedCard, drawTwoCard);
  assert.deepEqual(handAfterDrawTwo.playerHand, newExpectedRemainingHandTwo);
  assert.equal(handAfterDrawTwo.playerId, clientTwoSocket.id);
  assert.equal(
    roomAfterDrawTwoOne.playerCardCounts[clientTwoSocket.id],
    handAfterDrawTwo.playerHand.length,
  );

  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);
});
