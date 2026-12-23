function arrangeDeck(deck, drawOrder) {
  // Copy the original deck
  const deckCopy = [...deck];

  // Initialize selected cards array
  const selectedCards = [];

  // Iterate through the requested draw order
  for (const card of drawOrder) {
    // Find and validate each requested card
    const targetCardIndex = deckCopy.findIndex(
      (c) => c.color === card.color && c.value === card.value,
    );

    if (targetCardIndex === -1) {
      throw new Error(
        `Could not find card (${card.color}, ${card.value}) in the remaining deck.`,
      );
    }

    // Remove and store each matching card
    const [removedCard] = deckCopy.splice(targetCardIndex, 1);
    selectedCards.push(removedCard);
  }

  // Reverse the selected cards
  selectedCards.reverse();

  // Return the rearranged deck
  return [...deckCopy, ...selectedCards];
}

const alternateArrays = (arr1, arr2) => {
  const result = [];
  const maxLen = Math.max(arr1.length, arr2.length);

  for (let i = 0; i < maxLen; i++) {
    if (i < arr1.length) result.push(arr1[i]);
    if (i < arr2.length) result.push(arr2[i]);
  }

  return result;
};

module.exports = { arrangeDeck, alternateArrays };
