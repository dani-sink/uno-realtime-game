const { test } = require("node:test");
const assert = require("node:assert/strict");

const {
  isValidMove,
  getWildColorValidationError,
  getTurnSteps,
} = require("../../server/game/gameRules");

// =====================
// MOVE VALIDATION
// =====================

test("Accepts a card matching the discard color", () => {
  const selectedCard = { color: "red", value: "5" };
  const topDiscardCard = { color: "red", value: "2" };

  assert.equal(isValidMove(selectedCard, topDiscardCard), true);
});

test("Accepts a card matching the discard value", () => {
  const selectedCard = { color: "blue", value: "5" };
  const topDiscardCard = { color: "red", value: "5" };

  assert.equal(isValidMove(selectedCard, topDiscardCard), true);
});

test("Accepts a wild card", () => {
  const selectedCard = { color: "wild", value: "wild" };
  const topDiscardCard = { color: "green", value: "3" };

  assert.equal(isValidMove(selectedCard, topDiscardCard), true);
});

test("Rejects a card that does not satisfy the move rules", () => {
  const selectedCard = { color: "blue", value: "5" };
  const topDiscardCard = { color: "red", value: "2" };

  assert.equal(isValidMove(selectedCard, topDiscardCard), false);
});

// =====================
// WILD COLOR VALIDATION
// =====================

test("Accepts supported wild color selections", () => {
  const validColors = ["red", "blue", "yellow", "green"];

  for (const color of validColors) {
    assert.equal(getWildColorValidationError(color), null);
  }
});

test("Rejects a missing wild color selection", () => {
  const missingColors = [undefined, null, ""];

  for (const color of missingColors) {
    assert.equal(
      getWildColorValidationError(color),
      "No color chosen for wild card.",
    );
  }
});

test("Rejects an unsupported wild color selection", () => {
  assert.equal(
    getWildColorValidationError("purple"),
    "Invalid color choice for wild card.",
  );
});

// =====================
// TURN STEPS
// =====================

test("A number card advances the turn by one position", () => {
  const card = { color: "red", value: "5" };

  assert.equal(getTurnSteps(card), 1);
});

test("A skip card advances the turn by two positions", () => {
  const card = { color: "red", value: "skip" };

  assert.equal(getTurnSteps(card), 2);
});

test("A draw2 card advances the turn by two positions", () => {
  const card = { color: "red", value: "draw2" };

  assert.equal(getTurnSteps(card), 2);
});
