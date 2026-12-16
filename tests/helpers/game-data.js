function createDefaultGameData() {
  // Define the two default hands.
  const expectedHandOne = [
    { color: "blue", value: "2" },
    { color: "green", value: "7" },
    { color: "red", value: "5" },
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

  // Define the initial discard card.
  const initialDiscardCard = {
    color: "red",
    value: "3",
  };

  // Return the game data.
  return {
    expectedHandOne,
    expectedHandTwo,
    initialDiscardCard,
  };
}

module.exports = { createDefaultGameData };
