const isValidRoomId = (roomId) => {
  return typeof roomId === "string" && Boolean(roomId.trim());
};

const getGameplayValidationError = (room, playerId) => {
  if (!room) {
    return "Room not found.";
  }

  if (!room.players.includes(playerId)) {
    return "You are not a member of this room.";
  }

  if (room.gameStatus !== "in_progress") {
    return "Game is not active.";
  }

  if (room.currentTurn !== playerId) {
    return "It is not your turn.";
  }

  if (!room.hands[playerId]) {
    return "Player hand not found.";
  }

  return null;
};

const isValidCardPayload = (card) => {
  return (
    card !== null &&
    typeof card === "object" &&
    !Array.isArray(card) &&
    typeof card.color === "string" &&
    Boolean(card.color.trim()) &&
    typeof card.value === "string" &&
    Boolean(card.value.trim())
  );
};

module.exports = {
  isValidRoomId,
  getGameplayValidationError,
  isValidCardPayload,
};
