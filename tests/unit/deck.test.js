const { test } = require("node:test");
const assert = require("node:assert/strict");
const { arrangeDeck } = require("../helpers/deck");
const { notEqual } = require("node:assert");

test("Rearranges the deck to produce the requested drawing order", () => {
  // Arrange
  const deck = [
    { color: "red", value: "5" },
    { color: "blue", value: "3" },
    { color: "green", value: "7" },
    { color: "yellow", value: "2" },
    { color: "red", value: "9" },
  ];

  const drawOrder = [
    { color: "blue", value: "3" },
    { color: "red", value: "5" },
    { color: "yellow", value: "2" },
  ];

  // Act
  const arrangedDeck = arrangeDeck(deck, drawOrder);

  // Assert
  drawOrder.forEach((card) => {
    assert.deepEqual(arrangedDeck.pop(), card);
  });
  assert.equal(arrangedDeck.length, 2);
});

test("Preserves all cards and their frequencies when rearranging the deck", () => {
  // Arrange
  const deck = [
    { color: "red", value: "5" },
    { color: "blue", value: "3" },
    { color: "red", value: "5" },
    { color: "green", value: "7" },
    { color: "wild", value: "wild" },
    { color: "yellow", value: "2" },
  ];

  const drawOrder = [
    { color: "wild", value: "wild" },
    { color: "red", value: "5" },
    { color: "blue", value: "3" },
  ];

  const getCardFrequencies = (deck) => {
    const cardFrequencies = new Map();

    deck.forEach((card) => {
      const key = `${card.color}:${card.value}`;

      // common pattern for frequency counters
      cardFrequencies.set(key, (cardFrequencies.get(key) ?? 0) + 1);
    });

    return cardFrequencies;
  };

  // Act
  const originalFrequencies = getCardFrequencies(deck);
  const arrangedDeck = arrangeDeck(deck, drawOrder);
  const newFrequencies = getCardFrequencies(arrangedDeck);

  // Assert
  assert.equal(arrangedDeck.length, deck.length);
  assert.deepEqual(newFrequencies, originalFrequencies);
});

test("Handles multiple occurrences of identical cards", () => {
  // Arrange
  const deck = [
    { color: "red", value: "5" },
    { color: "blue", value: "3" },
    { color: "red", value: "5" },
    { color: "green", value: "7" },
    { color: "yellow", value: "2" },
  ];

  const drawOrder = [
    { color: "red", value: "5" },
    { color: "red", value: "5" },
    { color: "blue", value: "3" },
  ];

  // Act
  const arrangedDeck = arrangeDeck(deck, drawOrder);
  const firstDrawnCard = arrangedDeck.pop();
  const secondDrawnCard = arrangedDeck.pop();
  const thirdDrawnCard = arrangedDeck.pop();

  // Assert
  assert.deepEqual(firstDrawnCard, { color: "red", value: "5" });
  assert.deepEqual(secondDrawnCard, { color: "red", value: "5" });
  assert.deepEqual(thirdDrawnCard, { color: "blue", value: "3" });
  assert.notStrictEqual(firstDrawnCard, secondDrawnCard);
  assert.equal(arrangedDeck.length, 2);
  assert.deepEqual(arrangedDeck, [
    { color: "green", value: "7" },
    { color: "yellow", value: "2" },
  ]);
});

test("Does not mutate the original deck or drawing order", () => {
  // Arrange
  const deck = [
    { color: "red", value: "5" },
    { color: "blue", value: "3" },
    { color: "green", value: "7" },
    { color: "yellow", value: "2" },
  ];

  const drawOrder = [
    { color: "blue", value: "3" },
    { color: "yellow", value: "2" },
  ];

  const deckSnapshot = structuredClone(deck);
  const drawOrderSnapshot = structuredClone(drawOrder);

  // Act
  const arrangedDeck = arrangeDeck(deck, drawOrder);

  // Assert
  assert.deepEqual(deck, deckSnapshot);
  assert.deepEqual(drawOrder, drawOrderSnapshot);
  assert.notStrictEqual(arrangedDeck, deck);
  assert.notDeepEqual(arrangedDeck, deck);
});

test("Throws when a requested card is unavailable", () => {
  // Arrange
  const deck = [
    { color: "red", value: "5" },
    { color: "blue", value: "3" },
    { color: "green", value: "7" },
  ];

  const missingCardOrder = [{ color: "yellow", value: "9" }];

  const [missingCard] = missingCardOrder;

  const insufficientDuplicatesOrder = [
    { color: "red", value: "5" },
    { color: "red", value: "5" },
  ];

  const [duplicateCard] = insufficientDuplicatesOrder;

  const deckSnapshot = structuredClone(deck);

  // Act & Assert
  assert.throws(() => arrangeDeck(deck, missingCardOrder), {
    name: "Error",
    message: `Could not find card (${missingCard.color}, ${missingCard.value}) in the remaining deck.`,
  });

  assert.deepEqual(deck, deckSnapshot);

  assert.throws(() => arrangeDeck(deck, insufficientDuplicatesOrder), {
    name: "Error",
    message: `Could not find card (${duplicateCard.color}, ${duplicateCard.value}) in the remaining deck.`,
  });

  assert.deepEqual(deck, deckSnapshot);
});

test("Returns an unchanged deck copy when the drawing order is empty", () => {
  // Arrange
  const deck = [
    { color: "red", value: "5" },
    { color: "blue", value: "3" },
    { color: "green", value: "7" },
  ];

  const drawOrder = [];
  const deckSnapshot = structuredClone(deck);

  // Act
  const arrangedDeck = arrangeDeck(deck, drawOrder);

  // Assert
  assert.equal(arrangedDeck.length, deck.length);
  assert.deepEqual(arrangedDeck, deck);
  assert.notStrictEqual(arrangedDeck, deck);
  assert.deepEqual(deck, deckSnapshot);
  assert.equal(drawOrder.length, 0);
});
