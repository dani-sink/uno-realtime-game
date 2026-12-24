const { getPlayerCardCounts, getTopDiscardCard } = require("../game/gameState");

const buildRoomSummary = (roomId, room) => {
  return {
    roomId,
    playerList: room.players,
    gameStatus: room.gameStatus,
    currentTurn: room.currentTurn,
  };
};

const buildGameRoomUpdate = (
  roomId,
  room,
  { includeWinner = false, emptyDiscardAsNull = false } = {},
) => {
  const payload = {
    ...buildRoomSummary(roomId, room),
    topDiscardCard:
      emptyDiscardAsNull && room.discardPile.length === 0
        ? null
        : getTopDiscardCard(room),
    playerCardCounts: getPlayerCardCounts(room),
  };

  if (includeWinner) {
    payload.winner = room.winner;
  }

  return payload;
};

module.exports = {
  buildRoomSummary,
  buildGameRoomUpdate,
};
