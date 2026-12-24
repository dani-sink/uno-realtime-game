const getGameRoomKey = (roomId) => `game:${roomId}`;

const broadcastRoomUpdate = (io, roomId, payload) => {
  io.to(getGameRoomKey(roomId)).emit("room_update", payload);
};

const sendHandUpdate = (io, playerId, playerHand, drawnCards) => {
  const payload = {
    playerId,
    playerHand,
  };

  if (drawnCards !== undefined) {
    payload.drawnCards = drawnCards;
  }

  io.to(playerId).emit("hand_update", payload);
};

const broadcastGameEnd = (io, roomId, winner) => {
  io.to(getGameRoomKey(roomId)).emit("game_end", {
    roomId,
    winner,
  });
};

const sendActionError = (socket, action, message) => {
  socket.emit("action_error", {
    action,
    message,
  });
};

module.exports = {
  getGameRoomKey,
  broadcastRoomUpdate,
  sendHandUpdate,
  broadcastGameEnd,
  sendActionError,
};
