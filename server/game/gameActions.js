const { reshuffleDeckFromDiscard } = require("./deck");

const {
  getTopDiscardCard,
  findCardIndex,
  getPlayerAtOffset,
  advanceTurn,
  finishGame,
} = require("./gameState");

const {
  isValidMove,
  getWildColorValidationError,
  getTurnSteps,
} = require("./gameRules");

const drawCard = (room, playerId, shuffleRecycledDeck) => {
  // Recycle the discard pile if the deck is empty
  if (room.deck.length <= 0) {
    const reshuffled = reshuffleDeckFromDiscard(room, shuffleRecycledDeck);

    if (!reshuffled) {
      return {
        success: false,
        message: "Deck is empty and cannot be reshuffled",
      };
    }
  }

  // Draw a card and add it to the player's hand
  const drawnCard = room.deck.pop();
  room.hands[playerId].push(drawnCard);

  // Advance turn
  advanceTurn(room, playerId);

  return {
    success: true,
    drawnCards: [drawnCard],
  };
};

const playCard = ({
  room,
  playerId,
  cardPlayed,
  chosenColor,
  shuffleRecycledDeck,
}) => {
  // Ensure the player actually has the selected card
  const cardIndex = findCardIndex(room.hands[playerId], cardPlayed);

  if (cardIndex === -1) {
    return {
      success: false,
      message: "Card not found in hand.",
    };
  }

  // Retrieve the authoritative card from the player's hand
  const selectedCard = room.hands[playerId][cardIndex];

  // Validate move against the current top discard card
  const currentTopDiscardCard = getTopDiscardCard(room);

  if (!isValidMove(selectedCard, currentTopDiscardCard)) {
    return {
      success: false,
      message: "Invalid move. Card must match color, value, or be wild.",
    };
  }

  // Determine whether this valid move will end the game
  const isFinalCard = room.hands[playerId].length === 1;

  // Validate draw2 availability only if the game will continue
  if (!isFinalCard && selectedCard.value === "draw2" && room.deck.length < 2) {
    const recyclableCardCount = Math.max(0, room.discardPile.length - 1);

    const availableCardCount = room.deck.length + recyclableCardCount;

    if (availableCardCount < 2) {
      return {
        success: false,
        message: "Not enough cards left in the deck for draw2.",
      };
    }

    reshuffleDeckFromDiscard(room, shuffleRecycledDeck);
  }

  // Prepare the discard card
  let playedDiscardCard = selectedCard;

  if (selectedCard.color === "wild") {
    const colorValidationError = getWildColorValidationError(chosenColor);

    if (colorValidationError !== null) {
      return {
        success: false,
        message: colorValidationError,
      };
    }

    playedDiscardCard = {
      color: chosenColor,
      value: "wild",
      originalColor: "wild",
    };
  }

  // Apply the played card
  room.hands[playerId].splice(cardIndex, 1);
  room.discardPile.push(playedDiscardCard);

  // End the game immediately if the player has no cards left
  if (room.hands[playerId].length === 0) {
    finishGame(room, playerId);

    return {
      success: true,
      gameEnded: true,
      penalty: null,
    };
  }

  // Determine how many turn positions to advance
  const turnSteps = getTurnSteps(selectedCard);

  let penalty = null;

  // Apply draw2 effect to the next player
  if (selectedCard.value === "draw2") {
    const targetPlayerId = getPlayerAtOffset(room, playerId, 1);

    const firstDrawnCard = room.deck.pop();
    const secondDrawnCard = room.deck.pop();

    room.hands[targetPlayerId].push(firstDrawnCard, secondDrawnCard);

    penalty = {
      playerId: targetPlayerId,
      drawnCards: [firstDrawnCard, secondDrawnCard],
    };
  }

  // Advance turn
  advanceTurn(room, playerId, turnSteps);

  return {
    success: true,
    gameEnded: false,
    penalty,
  };
};

module.exports = {
  drawCard,
  playCard,
};
