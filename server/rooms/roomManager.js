const createRoom = (playerId) => {
  return {
    players: [playerId],
    deck: [],
    hands: {},
    discardPile: [],
    currentTurn: null,
    gameStatus: "waiting",
    winner: null,
  };
};

const getRoomAdmissionError = ({
  room,
  roomId,
  playerId,
  currentRoomId,
  maxPlayers,
}) => {
  // Prevent simultaneous membership in multiple game rooms
  if (currentRoomId !== null && currentRoomId !== roomId) {
    return {
      code: "ALREADY_IN_ANOTHER_ROOM",
      message: "Leave your current room before joining another room.",
    };
  }

  // A nonexistent room can be created
  if (!room) {
    return null;
  }

  // Prevent duplicate room membership
  if (room.players.includes(playerId)) {
    return {
      code: "ALREADY_IN_ROOM",
      message: "You are already a member of this room.",
    };
  }

  // Prevent joining a completed game
  if (room.gameStatus === "finished") {
    return {
      code: "ROOM_FINISHED",
      message: `Room ${roomId} is already finished.`,
    };
  }

  // Prevent overfilling room
  if (room.players.length >= maxPlayers) {
    return {
      code: "ROOM_FULL",
      message: `Room ${roomId} is full.`,
    };
  }

  return null;
};

const prepareRoomDeparture = ({ room, roomId, playerId, currentRoomId }) => {
  // Validate membership
  if (!room || currentRoomId !== roomId || !room.players.includes(playerId)) {
    return null;
  }

  // Determine remaining players
  const updatedPlayers = room.players.filter((id) => id !== playerId);

  return {
    roomId,
    room,
    updatedPlayers,
  };
};

const applyRoomDeparture = (roomState, { roomId, room, updatedPlayers }) => {
  // Delete empty room if necessary
  if (updatedPlayers.length === 0) {
    roomState.delete(roomId);

    return {
      roomDeleted: true,
      gameEndedByDeparture: false,
    };
  }

  // Update remaining players
  room.players = updatedPlayers;

  // Determine whether the game ends
  const gameEndedByDeparture =
    room.gameStatus === "in_progress" && updatedPlayers.length === 1;

  // If a player leaves during an active game,
  // declare the remaining player the winner.
  if (gameEndedByDeparture) {
    room.gameStatus = "finished";
    room.winner = updatedPlayers[0];
    room.currentTurn = null;
  }

  return {
    roomDeleted: false,
    gameEndedByDeparture,
  };
};

module.exports = {
  createRoom,
  getRoomAdmissionError,
  prepareRoomDeparture,
  applyRoomDeparture,
};
