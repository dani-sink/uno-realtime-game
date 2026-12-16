const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createDefaultGameData } = require("../helpers/game-data");

test("Returns the expected default game data", () => {
  // Arrange
  const expectedObj = {
    expectedHandOne: [
      { color: "blue", value: "2" },
      { color: "green", value: "7" },
      { color: "red", value: "5" },
      { color: "yellow", value: "4" },
      { color: "red", value: "1" },
      { color: "blue", value: "8" },
      { color: "green", value: "9" },
    ],
    expectedHandTwo: [
      { color: "blue", value: "6" },
      { color: "green", value: "3" },
      { color: "yellow", value: "8" },
      { color: "red", value: "2" },
      { color: "blue", value: "9" },
      { color: "yellow", value: "5" },
      { color: "green", value: "4" },
    ],
    initialDiscardCard: {
      color: "red",
      value: "3",
    },
  };

  // Act
  const actualGameData = createDefaultGameData();

  // Assert
  assert.deepEqual(actualGameData, expectedObj);
});

test("Returns independent game data on each invocation", () => {
  // Arrange and Act
  const gameDataOne = createDefaultGameData();
  const gameDataTwo = createDefaultGameData();

  // Assert
  assert.deepEqual(gameDataOne, gameDataTwo);
  assert.notStrictEqual(gameDataOne, gameDataTwo);
  assert.notStrictEqual(
    gameDataOne.expectedHandOne,
    gameDataTwo.expectedHandOne,
  );
  assert.notStrictEqual(
    gameDataOne.expectedHandTwo,
    gameDataTwo.expectedHandTwo,
  );

  for (const handOneCardGameOne of gameDataOne.expectedHandOne) {
    for (const handOneCardGameTwo of gameDataTwo.expectedHandOne) {
      assert.notStrictEqual(handOneCardGameOne, handOneCardGameTwo);
    }
  }

  for (const handTwoCardGameOne of gameDataOne.expectedHandTwo) {
    for (const handTwoCardGameTwo of gameDataTwo.expectedHandTwo) {
      assert.notStrictEqual(handTwoCardGameOne, handTwoCardGameTwo);
    }
  }

  assert.notStrictEqual(
    gameDataOne.initialDiscardCard,
    gameDataTwo.initialDiscardCard,
  );
});

test("Modifying one game configuration does not affect another", () => {
  // Arrange
  const gameDataOne = createDefaultGameData();
  const gameDataTwo = createDefaultGameData();

  const originalGameDataTwo = structuredClone(gameDataTwo);

  // Act
  gameDataOne.expectedHandOne[0].color = "yellow";
  gameDataOne.expectedHandTwo.pop();
  gameDataOne.initialDiscardCard.value = "8";

  // Assert
  assert.equal(gameDataOne.expectedHandOne[0].color, "yellow");
  assert.equal(gameDataOne.expectedHandTwo.length, 6);
  assert.equal(gameDataOne.initialDiscardCard.value, "8");

  assert.deepEqual(gameDataTwo, originalGameDataTwo);

  const gameDataThree = createDefaultGameData();
  assert.deepEqual(gameDataThree, originalGameDataTwo);
});
