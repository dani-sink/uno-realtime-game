const { test } = require("node:test");
const assert = require("node:assert/strict");

const {
  prepareFinalCardGame,
  playFinalCard,
} = require("../helpers/game-lifecycle");

const { collectSocketEvents } = require("../helpers/socket");

const { assertActionRejected } = require("../helpers/assertions");

async function assertImmediateVictory(
  t,
  preparedGame,
  { chosenColor, expectedTopDiscardCard = preparedGame.finalCard } = {},
) {
  const {
    clientOneSocket,
    clientTwoSocket,
    roomId,
    finalCard,
    roomBeforeFinalCard,
    handOneBeforeFinalCard,
    handTwoBeforeFinalCard,
  } = preparedGame;

  // Assert — Pre-victory state
  assert.equal(roomBeforeFinalCard.gameStatus, "in_progress");
  assert.equal(roomBeforeFinalCard.currentTurn, clientOneSocket.id);

  assert.deepEqual(handOneBeforeFinalCard.playerHand, [finalCard]);

  assert.equal(roomBeforeFinalCard.playerCardCounts[clientOneSocket.id], 1);

  assert.equal(
    roomBeforeFinalCard.playerCardCounts[clientTwoSocket.id],
    handTwoBeforeFinalCard.playerHand.length,
  );

  const monitoredEvents = [
    "room_update",
    "hand_update",
    "game_end",
    "action_error",
  ];

  const eventsOne = collectSocketEvents(t, clientOneSocket, monitoredEvents);

  const eventsTwo = collectSocketEvents(t, clientTwoSocket, monitoredEvents);

  // Act — Play the winning card
  const { finalRoomOne, finalRoomTwo, finalHandOne, gameEndOne, gameEndTwo } =
    await playFinalCard(preparedGame, { chosenColor });

  // Assert — Final shared game state
  const expectedFinalRoom = {
    roomId,
    playerList: roomBeforeFinalCard.playerList,
    gameStatus: "finished",
    currentTurn: null,
    topDiscardCard: expectedTopDiscardCard,
    playerCardCounts: {
      [clientOneSocket.id]: 0,
      [clientTwoSocket.id]: handTwoBeforeFinalCard.playerHand.length,
    },
    winner: clientOneSocket.id,
  };

  assert.deepEqual(finalRoomOne, expectedFinalRoom);
  assert.deepEqual(finalRoomTwo, expectedFinalRoom);

  // Assert — Winner's hand
  assert.deepEqual(finalHandOne, {
    playerId: clientOneSocket.id,
    playerHand: [],
  });

  // Assert — Game completion
  const expectedGameEnd = {
    roomId,
    winner: clientOneSocket.id,
  };

  assert.deepEqual(gameEndOne, expectedGameEnd);
  assert.deepEqual(gameEndTwo, expectedGameEnd);

  // Assert — Event distribution
  assert.deepEqual(eventsOne, {
    room_update: [finalRoomOne],
    hand_update: [finalHandOne],
    game_end: [gameEndOne],
    action_error: [],
  });

  assert.deepEqual(eventsTwo, {
    room_update: [finalRoomTwo],
    hand_update: [],
    game_end: [gameEndTwo],
    action_error: [],
  });

  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);
}

const finalActionCardTestCases = [
  {
    name: "skip",
    finalCard: {
      color: "red",
      value: "skip",
    },
  },
  {
    name: "draw2",
    finalCard: {
      color: "red",
      value: "draw2",
    },
  },
  {
    name: "wild",
    finalCard: {
      color: "wild",
      value: "wild",
    },
    chosenColor: "blue",
    expectedTopDiscardCard: {
      color: "blue",
      value: "wild",
      originalColor: "wild",
    },
  },
];

for (const {
  name,
  finalCard,
  chosenColor,
  expectedTopDiscardCard,
} of finalActionCardTestCases) {
  test(`Playing a final ${name} card ends the game immediately without subsequent action effects`, async (t) => {
    // Arrange
    const preparedGame = await prepareFinalCardGame(t, finalCard);

    // Act and Assert
    await assertImmediateVictory(t, preparedGame, {
      chosenColor,
      expectedTopDiscardCard,
    });
  });
}

const invalidFinalWildTestCases = [
  {
    name: "missing color selection",
    chosenColor: undefined,
    expectedMessage: "No color chosen for wild card.",
  },
  {
    name: "invalid color selection",
    chosenColor: "purple",
    expectedMessage: "Invalid color choice for wild card.",
  },
];

for (const {
  name,
  chosenColor,
  expectedMessage,
} of invalidFinalWildTestCases) {
  test(`Rejects a final wild card with ${name} and allows a subsequent valid victory`, async (t) => {
    // Arrange
    const finalCard = {
      color: "wild",
      value: "wild",
    };

    const preparedGame = await prepareFinalCardGame(t, finalCard);

    const { clientOneSocket, clientTwoSocket, roomId } = preparedGame;

    const monitoredEvents = [
      "room_update",
      "hand_update",
      "game_end",
      "action_error",
    ];

    const eventsOne = collectSocketEvents(t, clientOneSocket, monitoredEvents);

    const eventsTwo = collectSocketEvents(t, clientTwoSocket, monitoredEvents);

    const payload = {
      roomId,
      cardPlayed: finalCard,
    };

    if (chosenColor !== undefined) {
      payload.chosenColor = chosenColor;
    }

    // Act — Attempt an invalid winning move
    await assertActionRejected({
      clientSocket: clientOneSocket,
      action: "play_card",
      payload,
      expectedMessage,
    });

    // Assert — Rejection without game completion
    const expectedError = {
      action: "play_card",
      message: expectedMessage,
    };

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

    // Act and Assert — Recover with a valid winning move
    await assertImmediateVictory(t, preparedGame, {
      chosenColor: "blue",
      expectedTopDiscardCard: {
        color: "blue",
        value: "wild",
        originalColor: "wild",
      },
    });

    // Assert — No additional errors or completion events
    assert.deepEqual(eventsOne.action_error, [expectedError]);
    assert.deepEqual(eventsTwo.action_error, []);

    assert.equal(eventsOne.game_end.length, 1);
    assert.equal(eventsTwo.game_end.length, 1);
  });
}

test("Playing a final draw2 from an exhausted deck does not recycle available discarded cards", async (t) => {
  // Arrange
  const finalCard = {
    color: "red",
    value: "draw2",
  };

  let recycleCallCount = 0;

  const preparedGame = await prepareFinalCardGame(t, finalCard, {
    deckMode: "empty-before-final",
    shuffleRecycledDeck: (deck) => {
      recycleCallCount += 1;
      return [...deck];
    },
  });

  // Assert — No recycling occurred during preparation
  assert.equal(recycleCallCount, 0);

  // Act and Assert — Immediate victory
  await assertImmediateVictory(t, preparedGame);

  // Assert — A winning move must not recycle cards
  assert.equal(
    recycleCallCount,
    0,
    "The final draw2 must not trigger deck recycling.",
  );
});

test("Playing a final draw2 succeeds when no penalty cards are available", async (t) => {
  // Arrange
  const finalCard = {
    color: "red",
    value: "draw2",
  };

  let recycleCallCount = 0;

  const preparedGame = await prepareFinalCardGame(t, finalCard, {
    deckMode: "empty-after-deal",
    shuffleRecycledDeck: (deck) => {
      recycleCallCount += 1;
      return [...deck];
    },
  });

  // Assert — Six draws were resolved through recycling
  assert.equal(recycleCallCount, 6);

  // Collect errors for useful diagnostics if victory fails
  const eventsOne = collectSocketEvents(t, preparedGame.clientOneSocket, [
    "action_error",
  ]);

  // Act and Assert — The final draw2 must still win
  try {
    await assertImmediateVictory(t, preparedGame);
  } catch (error) {
    assert.deepEqual(
      eventsOne.action_error,
      [],
      "A valid winning draw2 must not be rejected.",
    );

    throw error;
  }

  // Assert — No additional recycling occurred
  assert.equal(recycleCallCount, 6);
});
