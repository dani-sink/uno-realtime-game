const VALID_COLORS = ["green", "blue", "yellow", "red"];

const isValidMove = (selectedCard, currentTopDiscardCard) => {
  return (
    selectedCard.color === currentTopDiscardCard.color ||
    selectedCard.value === currentTopDiscardCard.value ||
    selectedCard.color === "wild"
  );
};

const getWildColorValidationError = (chosenColor) => {
  if (!chosenColor) {
    return "No color chosen for wild card.";
  }

  if (!VALID_COLORS.includes(chosenColor)) {
    return "Invalid color choice for wild card.";
  }

  return null;
};

const getTurnSteps = (selectedCard) => {
  if (selectedCard.value === "skip" || selectedCard.value === "draw2") {
    return 2;
  }

  return 1;
};

module.exports = {
  isValidMove,
  getWildColorValidationError,
  getTurnSteps,
};
