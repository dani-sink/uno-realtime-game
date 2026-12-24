const { drawCard, playCard } = require("../game/gameActions");

const { buildGameRoomUpdate } = require("./payloads");

const {
  broadcastRoomUpdate,
  sendHandUpdate,
  broadcastGameEnd,
  sendActionError,
} = require("./broadcasts");

const {
  isValidRoomId,
  getGameplayValidationError,
  isValidCardPayload,
} = require("./validation");

const registerGameplayHandlers = ({
  io,
  socket,
  roomState,
  shuffleRecycledDeck,
}) => {
  // =====================
  // PLAY CARD
  // =====================
  socket.on("play_card", (payload) => {
    const roomId = payload?.roomId;
    const cardPlayed = payload?.cardPlayed;
    const chosenColor = payload?.chosenColor;

    // Validate room ID
    if (!isValidRoomId(roomId)) {
      sendActionError(socket, "play_card", "Room ID is required.");
      return;
    }

    const playerId = socket.id;
    const room = roomState.get(roomId);

    const validationError = getGameplayValidationError(room, playerId);

    if (validationError !== null) {
      sendActionError(socket, "play_card", validationError);
      return;
    }

    // Validate submitted card structure
    if (!isValidCardPayload(cardPlayed)) {
      sendActionError(socket, "play_card", "Invalid card payload.");
      return;
    }

    // Execute gameplay operation
    const result = playCard({
      room,
      playerId,
      cardPlayed,
      chosenColor,
      shuffleRecycledDeck,
    });

    if (!result.success) {
      sendActionError(socket, "play_card", result.message);
      return;
    }

    // Send private hand update to the penalty recipient
    if (result.penalty !== null) {
      const { playerId: targetPlayerId, drawnCards } = result.penalty;

      sendHandUpdate(
        io,
        targetPlayerId,
        room.hands[targetPlayerId],
        drawnCards,
      );
    }

    // Broadcast updated shared game state
    broadcastRoomUpdate(
      io,
      roomId,
      buildGameRoomUpdate(roomId, room, {
        includeWinner: result.gameEnded,
      }),
    );

    // Send updated hand to the acting player
    sendHandUpdate(io, playerId, room.hands[playerId]);

    // Broadcast game completion if necessary
    if (result.gameEnded) {
      broadcastGameEnd(io, roomId, room.winner);
    }
  });

  // =====================
  // DRAW CARD
  // =====================
  socket.on("draw_card", (payload) => {
    const roomId = payload?.roomId;

    // Validate room ID
    if (!isValidRoomId(roomId)) {
      sendActionError(socket, "draw_card", "Room ID is required.");
      return;
    }

    const playerId = socket.id;
    const room = roomState.get(roomId);

    const validationError = getGameplayValidationError(room, playerId);

    if (validationError !== null) {
      sendActionError(socket, "draw_card", validationError);
      return;
    }

    // Execute gameplay operation
    const result = drawCard(room, playerId, shuffleRecycledDeck);

    if (!result.success) {
      sendActionError(socket, "draw_card", result.message);
      return;
    }

    // Broadcast updated game state
    broadcastRoomUpdate(io, roomId, buildGameRoomUpdate(roomId, room));

    // Send updated hand to the acting player
    sendHandUpdate(io, playerId, room.hands[playerId], result.drawnCards);
  });
};

module.exports = {
  registerGameplayHandlers,
};
