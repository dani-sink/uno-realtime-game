const { test } = require("node:test");
const assert = require("node:assert/strict");

const {
  createDeck,
  shuffleDeck,
  reshuffleDeckFromDiscard,
} = require("../../server/game/deck");

const getCardFrequencies = (cards) => {
  const frequencies = new Map();

  for (const card of cards) {
    const key = `${card.color}:${card.value}`;

    frequencies.set(key, (frequencies.get(key) ?? 0) + 1);
  }

  return frequencies;
};

// =====================
// DECK CREATION
// =====================

test("Creates a deck with the expected card frequencies", () => {
  const deck = createDeck(["cyan", "magenta"], ["0", "3"], ["pulse"]);

  const expectedFrequencies = new Map([
    ["cyan:0", 1],
    ["cyan:3", 2],
    ["cyan:pulse", 2],
    ["magenta:0", 1],
    ["magenta:3", 2],
    ["magenta:pulse", 2],
    ["wild:wild", 4],
  ]);

  assert.equal(deck.length, 14);

  assert.deepEqual(getCardFrequencies(deck), expectedFrequencies);
});

test("Creates independent decks on successive invocations", () => {
  const firstDeck = createDeck(["red"], ["5"], []);
  const secondDeck = createDeck(["red"], ["5"], []);

  const originalSecondDeck = structuredClone(secondDeck);

  assert.notEqual(firstDeck, secondDeck);
  assert.notEqual(firstDeck[0], secondDeck[0]);

  firstDeck[0].value = "changed";
  firstDeck.pop();

  assert.deepEqual(secondDeck, originalSecondDeck);
});

// =====================
// DECK SHUFFLING
// =====================

test("Shuffling preserves card frequencies and does not mutate the input array", () => {
  const originalDeck = createDeck(["red", "blue"], ["0", "1", "2"], ["skip"]);

  const originalSnapshot = structuredClone(originalDeck);

  const shuffledDeck = shuffleDeck(originalDeck);

  assert.notEqual(shuffledDeck, originalDeck);

  assert.equal(shuffledDeck.length, originalDeck.length);

  assert.deepEqual(
    getCardFrequencies(shuffledDeck),
    getCardFrequencies(originalDeck),
  );

  assert.deepEqual(originalDeck, originalSnapshot);
});

test("Shuffling handles empty and single-card decks", () => {
  const emptyDeck = [];
  const singleCardDeck = [{ color: "red", value: "5" }];

  const shuffledEmptyDeck = shuffleDeck(emptyDeck);
  const shuffledSingleCardDeck = shuffleDeck(singleCardDeck);

  assert.deepEqual(shuffledEmptyDeck, []);
  assert.notEqual(shuffledEmptyDeck, emptyDeck);

  assert.deepEqual(shuffledSingleCardDeck, singleCardDeck);

  assert.notEqual(shuffledSingleCardDeck, singleCardDeck);
});

// =====================
// DECK RECYCLING
// =====================

test("Rejects recycling when no discard cards are available without mutating state", () => {
  const discardPiles = [[], [{ color: "red", value: "5" }]];

  for (const discardPile of discardPiles) {
    const room = {
      deck: [{ color: "blue", value: "2" }],
      discardPile,
    };

    const previousState = structuredClone(room);

    const unexpectedShuffle = () => {
      assert.fail("Shuffle should not be called.");
    };

    const result = reshuffleDeckFromDiscard(room, unexpectedShuffle);

    assert.equal(result, false);
    assert.deepEqual(room, previousState);
  }
});

test("Recycling preserves the top discard and remaining deck while normalizing wild cards", () => {
  const existingDeckCard = {
    color: "green",
    value: "3",
  };

  const recyclableCard = {
    color: "red",
    value: "5",
  };

  const playedWild = {
    color: "blue",
    value: "wild",
    originalColor: "wild",
  };

  const normalizedWild = {
    color: "wild",
    value: "wild",
  };

  const topDiscardCard = {
    color: "yellow",
    value: "7",
  };

  const room = {
    deck: [existingDeckCard],
    discardPile: [recyclableCard, playedWild, topDiscardCard],
  };

  let shuffleCalls = 0;

  const deterministicShuffle = (cards) => {
    shuffleCalls += 1;

    assert.deepEqual(cards, [recyclableCard, normalizedWild]);

    return [...cards].reverse();
  };

  const result = reshuffleDeckFromDiscard(room, deterministicShuffle);

  assert.equal(result, true);
  assert.equal(shuffleCalls, 1);

  // Preserve the original top discard.
  assert.deepEqual(room.discardPile, [topDiscardCard]);
  assert.equal(room.discardPile[0], topDiscardCard);

  // Preserve the existing deck and append recycled cards
  // beneath it, because drawing uses pop().
  assert.deepEqual(room.deck, [
    normalizedWild,
    recyclableCard,
    existingDeckCard,
  ]);

  assert.equal(room.deck.at(-1), existingDeckCard);

  // All four original cards remain represented.
  assert.equal(room.deck.length + room.discardPile.length, 4);

  // The previously played wild object remains unchanged.
  assert.deepEqual(playedWild, {
    color: "blue",
    value: "wild",
    originalColor: "wild",
  });
});
