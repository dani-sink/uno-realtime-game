const { test } = require("node:test");
const assert = require("node:assert/strict");

const {
  getPlayerCardCounts,
  getTopDiscardCard,
  initializeGame,
  findCardIndex,
  getPlayerAtOffset,
  advanceTurn,
  finishGame,
} = require("../../server/game/gameState");

const createRoomFixture = () => {
  return {
    players: ["player-1", "player-2"],
    deck: [],
    hands: {
      "player-1": [],
      "player-2": [],
    },
    discardPile: [],
    currentTurn: "player-1",
    gameStatus: "waiting",
    winner: null,
  };
};

// =====================
// STATE QUERIES
// =====================

test("Returns card counts for current room members only", () => {
  const room = createRoomFixture();

  room.hands["player-1"] = [
    { color: "red", value: "1" },
    { color: "blue", value: "2" },
  ];

  room.hands["player-2"] = [{ color: "green", value: "3" }];

  room.hands["former-player"] = [{ color: "yellow", value: "4" }];

  assert.deepEqual(getPlayerCardCounts(room), {
    "player-1": 2,
    "player-2": 1,
  });
});

test("Returns the top discard card", () => {
  const room = createRoomFixture();

  const topCard = { color: "blue", value: "5" };

  room.discardPile = [{ color: "red", value: "1" }, topCard];

  assert.equal(getTopDiscardCard(room), topCard);
});

test("Returns undefined when the discard pile is empty", () => {
  const room = createRoomFixture();

  assert.equal(getTopDiscardCard(room), undefined);
});

// =====================
// CARD LOOKUP
// =====================

test("Finds the first card matching color and value", () => {
  const hand = [
    { color: "blue", value: "5" },
    { color: "red", value: "5" },
    { color: "red", value: "5" },
  ];

  const submittedCard = {
    color: "red",
    value: "5",
    clientMetadata: "ignored",
  };

  assert.equal(findCardIndex(hand, submittedCard), 1);
});

test("Returns minus one when the requested card is absent", () => {
  const hand = [{ color: "blue", value: "5" }];

  const submittedCard = {
    color: "red",
    value: "5",
  };

  assert.equal(findCardIndex(hand, submittedCard), -1);
});

// =====================
// TURN MANAGEMENT
// =====================

test("Finds a player by circular offset without changing the turn", () => {
  const room = createRoomFixture();

  assert.equal(getPlayerAtOffset(room, "player-1"), "player-2");

  assert.equal(getPlayerAtOffset(room, "player-2"), "player-1");

  assert.equal(getPlayerAtOffset(room, "player-1", 2), "player-1");

  assert.equal(room.currentTurn, "player-1");
});

test("Advances the current turn using the requested number of steps", () => {
  const room = createRoomFixture();

  advanceTurn(room, "player-1");

  assert.equal(room.currentTurn, "player-2");

  advanceTurn(room, "player-2", 2);

  assert.equal(room.currentTurn, "player-2");
});

// =====================
// GAME COMPLETION
// =====================

test("Finishes the game without changing unrelated room state", () => {
  const room = createRoomFixture();

  room.gameStatus = "in_progress";

  const previousState = structuredClone(room);

  finishGame(room, "player-1");

  assert.deepEqual(room, {
    ...previousState,
    winner: "player-1",
    gameStatus: "finished",
    currentTurn: null,
  });
});

// =====================
// GAME INITIALIZATION
// =====================

test("Initializes a game using the injected deck order without mutating the prepared deck", () => {
  const room = createRoomFixture();

  let preparedDeck;
  let originalDeckOrder;
  let shuffleCalls = 0;

  const deterministicShuffle = (deck) => {
    shuffleCalls += 1;

    preparedDeck = deck;
    originalDeckOrder = [...deck];

    return preparedDeck;
  };

  initializeGame(room, deterministicShuffle);

  // The injected shuffling function was used.
  assert.equal(shuffleCalls, 1);

  // Cards are drawn from the end of the deck.
  const drawingOrder = [...originalDeckOrder].reverse();

  const dealtCards = drawingOrder.slice(0, 14);

  const expectedHandOne = dealtCards.filter((_, index) => index % 2 === 0);

  const expectedHandTwo = dealtCards.filter((_, index) => index % 2 === 1);

  assert.deepEqual(room.hands["player-1"], expectedHandOne);

  assert.deepEqual(room.hands["player-2"], expectedHandTwo);

  assert.deepEqual(room.discardPile, [drawingOrder[14]]);

  assert.deepEqual(room.deck, originalDeckOrder.slice(0, -15));

  // Game initialization copied the prepared deck.
  assert.notEqual(room.deck, preparedDeck);
  assert.deepEqual(preparedDeck, originalDeckOrder);

  // Verify the initial game state.
  assert.equal(room.currentTurn, "player-1");
  assert.equal(room.gameStatus, "in_progress");
  assert.equal(room.winner, null);
});
