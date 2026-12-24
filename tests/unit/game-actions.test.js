const { test } = require("node:test");
const assert = require("node:assert/strict");

const { drawCard, playCard } = require("../../server/game/gameActions");

const createRoomFixture = () => {
  return {
    players: ["player-1", "player-2"],

    deck: [
      { color: "blue", value: "9" },
      { color: "green", value: "7" },
    ],

    hands: {
      "player-1": [
        { color: "red", value: "5" },
        { color: "blue", value: "4" },
      ],
      "player-2": [{ color: "yellow", value: "8" }],
    },

    discardPile: [{ color: "red", value: "2" }],

    currentTurn: "player-1",
    gameStatus: "in_progress",
    winner: null,
  };
};

const unexpectedShuffle = () => {
  assert.fail("Deck recycling should not be necessary.");
};

const playAsPlayerOne = (room, cardPlayed, options = {}) => {
  return playCard({
    room,
    playerId: "player-1",
    cardPlayed,
    shuffleRecycledDeck: unexpectedShuffle,
    ...options,
  });
};

// =====================
// DRAW CARD
// =====================

test("Drawing a card updates the hand, deck and current turn", () => {
  const room = createRoomFixture();
  const previousState = structuredClone(room);

  const expectedDrawnCard = {
    color: "green",
    value: "7",
  };

  const result = drawCard(room, "player-1", unexpectedShuffle);

  assert.deepEqual(result, {
    success: true,
    drawnCards: [expectedDrawnCard],
  });

  assert.deepEqual(room, {
    ...previousState,

    deck: [{ color: "blue", value: "9" }],

    hands: {
      ...previousState.hands,
      "player-1": [...previousState.hands["player-1"], expectedDrawnCard],
    },

    currentTurn: "player-2",
  });
});

test("Drawing from an empty deck recycles available discard cards", () => {
  const room = createRoomFixture();

  const recyclableCard = {
    color: "blue",
    value: "3",
  };

  const topDiscardCard = {
    color: "red",
    value: "2",
  };

  room.deck = [];
  room.discardPile = [recyclableCard, topDiscardCard];

  let shuffleCalls = 0;

  const deterministicShuffle = (cards) => {
    shuffleCalls += 1;

    assert.deepEqual(cards, [recyclableCard]);

    return [...cards];
  };

  const result = drawCard(room, "player-1", deterministicShuffle);

  assert.deepEqual(result, {
    success: true,
    drawnCards: [recyclableCard],
  });

  assert.equal(shuffleCalls, 1);
  assert.deepEqual(room.deck, []);
  assert.deepEqual(room.discardPile, [topDiscardCard]);
  assert.deepEqual(room.hands["player-1"].at(-1), recyclableCard);
  assert.equal(room.currentTurn, "player-2");
});

test("Rejects drawing when no cards are available without mutating state", () => {
  const room = createRoomFixture();

  room.deck = [];

  const previousState = structuredClone(room);

  const result = drawCard(room, "player-1", unexpectedShuffle);

  assert.deepEqual(result, {
    success: false,
    message: "Deck is empty and cannot be reshuffled",
  });

  assert.deepEqual(room, previousState);
});

// =====================
// PLAY CARD
// =====================

test("Playing a card uses server-owned data and advances the turn", () => {
  const room = createRoomFixture();

  const serverOwnedCard = room.hands["player-1"][0];

  const submittedCard = {
    ...serverOwnedCard,
    originalColor: "wild",
    clientMetadata: "unexpected-property",
  };

  const previousState = structuredClone(room);

  const result = playAsPlayerOne(room, submittedCard);

  assert.deepEqual(result, {
    success: true,
    gameEnded: false,
    penalty: null,
  });

  assert.deepEqual(room, {
    ...previousState,

    hands: {
      ...previousState.hands,
      "player-1": [{ color: "blue", value: "4" }],
    },

    discardPile: [...previousState.discardPile, { color: "red", value: "5" }],

    currentTurn: "player-2",
  });

  // The actual discarded card is server-owned.
  assert.equal(room.discardPile.at(-1), serverOwnedCard);
});

test("Rejects playing a card not present in the player's hand without mutation", () => {
  const room = createRoomFixture();
  const previousState = structuredClone(room);

  const result = playAsPlayerOne(room, {
    color: "red",
    value: "9",
  });

  assert.deepEqual(result, {
    success: false,
    message: "Card not found in hand.",
  });

  assert.deepEqual(room, previousState);
});

test("Rejects an illegal move without mutating game state", () => {
  const room = createRoomFixture();
  const previousState = structuredClone(room);

  const result = playAsPlayerOne(room, {
    color: "blue",
    value: "4",
  });

  assert.deepEqual(result, {
    success: false,
    message: "Invalid move. Card must match color, value, or be wild.",
  });

  assert.deepEqual(room, previousState);
});

// =====================
// WILD CARD
// =====================

test("Rejects missing and invalid wild color selections without mutation", () => {
  const room = createRoomFixture();

  const wildCard = {
    color: "wild",
    value: "wild",
  };

  room.hands["player-1"][0] = wildCard;

  const previousState = structuredClone(room);

  const cases = [
    {
      chosenColor: undefined,
      expectedMessage: "No color chosen for wild card.",
    },
    {
      chosenColor: "purple",
      expectedMessage: "Invalid color choice for wild card.",
    },
  ];

  for (const { chosenColor, expectedMessage } of cases) {
    const result = playAsPlayerOne(room, wildCard, {
      chosenColor,
    });

    assert.deepEqual(result, {
      success: false,
      message: expectedMessage,
    });

    assert.deepEqual(room, previousState);
  }
});

test("Playing a valid wild card creates the expected discard representation", () => {
  const room = createRoomFixture();

  const wildCard = {
    color: "wild",
    value: "wild",
  };

  room.hands["player-1"][0] = wildCard;

  const result = playAsPlayerOne(room, wildCard, {
    chosenColor: "blue",
  });

  assert.deepEqual(result, {
    success: true,
    gameEnded: false,
    penalty: null,
  });

  assert.deepEqual(room.discardPile.at(-1), {
    color: "blue",
    value: "wild",
    originalColor: "wild",
  });

  assert.deepEqual(room.hands["player-1"], [{ color: "blue", value: "4" }]);

  assert.deepEqual(wildCard, {
    color: "wild",
    value: "wild",
  });

  assert.equal(room.currentTurn, "player-2");
});

// =====================
// DRAW2 EFFECT
// =====================

test("Playing draw2 returns the penalty recipient and drawn cards", () => {
  const room = createRoomFixture();

  const draw2Card = {
    color: "red",
    value: "draw2",
  };

  room.hands["player-1"][0] = draw2Card;

  const originalOpponentHand = [...room.hands["player-2"]];

  const expectedDrawnCards = [
    { color: "green", value: "7" },
    { color: "blue", value: "9" },
  ];

  const result = playAsPlayerOne(room, draw2Card);

  assert.deepEqual(result, {
    success: true,
    gameEnded: false,
    penalty: {
      playerId: "player-2",
      drawnCards: expectedDrawnCards,
    },
  });

  assert.deepEqual(room.hands["player-2"], [
    ...originalOpponentHand,
    ...expectedDrawnCards,
  ]);

  assert.deepEqual(room.hands["player-1"], [{ color: "blue", value: "4" }]);

  assert.deepEqual(room.deck, []);
  assert.deepEqual(room.discardPile.at(-1), draw2Card);

  assert.equal(room.currentTurn, "player-1");
  assert.equal(room.gameStatus, "in_progress");
});

test("Rejects draw2 when insufficient penalty cards are available without mutation", () => {
  const room = createRoomFixture();

  const draw2Card = {
    color: "red",
    value: "draw2",
  };

  room.hands["player-1"][0] = draw2Card;
  room.deck = [];

  const previousState = structuredClone(room);

  const result = playAsPlayerOne(room, draw2Card);

  assert.deepEqual(result, {
    success: false,
    message: "Not enough cards left in the deck for draw2.",
  });

  assert.deepEqual(room, previousState);
});

// =====================
// IMMEDIATE VICTORY
// =====================

test("A winning draw2 completes the game without requiring or applying a penalty", () => {
  const room = createRoomFixture();

  const finalCard = {
    color: "red",
    value: "draw2",
  };

  room.hands["player-1"] = [finalCard];

  // There are no cards available for a penalty.
  room.deck = [];

  const previousState = structuredClone(room);

  const result = playAsPlayerOne(room, finalCard);

  assert.deepEqual(result, {
    success: true,
    gameEnded: true,
    penalty: null,
  });

  assert.deepEqual(room, {
    ...previousState,

    hands: {
      ...previousState.hands,
      "player-1": [],
    },

    discardPile: [...previousState.discardPile, finalCard],

    gameStatus: "finished",
    winner: "player-1",
    currentTurn: null,
  });
});
