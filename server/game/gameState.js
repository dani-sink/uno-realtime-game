const getPlayerCardCounts = (room) => {
  const playerCardCounts = {};

  for (const playerId of room.players) {
    playerCardCounts[playerId] = room.hands[playerId].length;
  }

  return playerCardCounts;
};

const getTopDiscardCard = (room) => {
  return room.discardPile[room.discardPile.length - 1];
};

module.exports = {
  getPlayerCardCounts,
  getTopDiscardCard,
};
