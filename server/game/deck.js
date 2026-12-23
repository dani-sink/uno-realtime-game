const createDeck = (colors, numbers, actions) => {
  let fullDeck = [];
  for (const color of colors) {
    for (const num of numbers) {
      // Add duplicates for each number card except 0
      if (num !== "0") {
        fullDeck.push({ color: color, value: num });
      }
      fullDeck.push({ color: color, value: num });
    }

    // Add duplicates for each action card
    for (const action of actions) {
      fullDeck.push({ color: color, value: action });
      fullDeck.push({ color: color, value: action });
    }
  }

  // Add 4 wild cards
  for (let i = 0; i < 4; i++) {
    fullDeck.push({ color: "wild", value: "wild" });
  }
  return fullDeck;
};

// Uses Fisher-Yates shuffling algorithm
const shuffleDeck = (deck) => {
  let shuffledDeck = [...deck];
  for (let i = deck.length - 1; i > 0; i--) {
    let j = Math.floor(Math.random() * (i + 1));
    [shuffledDeck[i], shuffledDeck[j]] = [shuffledDeck[j], shuffledDeck[i]];
  }

  return shuffledDeck;
};

const reshuffleDeckFromDiscard = (room, shuffleRecycledDeck) => {
  // Need at least one top card + one extra card to reshuffle
  if (room.discardPile.length <= 1) {
    return false;
  }

  const topCardIndex = room.discardPile.length - 1;
  const currentTopDiscardCard = room.discardPile[topCardIndex];

  // Everything except the top discard card goes back into the deck
  const restOfDiscardPile = room.discardPile
    .slice(0, topCardIndex)
    .map((card) => {
      // Reset played wild cards back to normal wild cards
      if (card.value === "wild") {
        return {
          color: "wild",
          value: "wild",
        };
      }
      return card;
    });

  room.deck = [...shuffleRecycledDeck(restOfDiscardPile), ...room.deck];
  room.discardPile = [currentTopDiscardCard];
  return true;
};

module.exports = {
  createDeck,
  shuffleDeck,
  reshuffleDeckFromDiscard,
};
