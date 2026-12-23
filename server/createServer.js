const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");
const { shuffleDeck } = require("./game/deck");
const { initializeGame } = require("./game/gameState");
const { buildRoomSummary, buildGameRoomUpdate } = require("./socket/payloads");
const {
  getGameRoomKey,
  broadcastRoomUpdate,
  sendHandUpdate,
  broadcastGameEnd,
  sendActionError,
} = require("./socket/broadcasts");
const {
  isValidRoomId,
  getGameplayValidationError,
  isValidCardPayload,
} = require("./socket/validation");
const {
  createRoom,
  getRoomAdmissionError,
  prepareRoomDeparture,
  applyRoomDeparture,
} = require("./rooms/roomManager");
const { drawCard, playCard } = require("./game/gameActions");

const numPlayers = 2;

function createServer({
  shuffleInitialDeck = shuffleDeck,
  shuffleRecycledDeck = shuffleDeck,
} = {}) {
  const app = express();
  app.use(cors());

  const server = http.createServer(app);

  const io = new Server(server, {
    cors: {
      origin: "*",
    },
  });

  // roomId -> { players: [socketId1, socketId2] }
  const roomState = new Map();

  function removePlayerFromRoom(socket, roomId) {
    const room = roomState.get(roomId);

    // Prepare and validate departure
    const departure = prepareRoomDeparture({
      room,
      roomId,
      playerId: socket.id,
      currentRoomId: socket.data.gameRoomId,
    });

    if (departure === null) {
      return false;
    }

    // Remove Socket.IO room membership
    socket.leave(getGameRoomKey(roomId));

    // Clear tracked membership
    socket.data.gameRoomId = null;

    // Apply room state changes
    const { roomDeleted, gameEndedByDeparture } = applyRoomDeparture(
      roomState,
      departure,
    );

    if (roomDeleted) {
      console.log(`Room ${roomId} deleted`);
      return true;
    }

    // Broadcast updated game state
    broadcastRoomUpdate(
      io,
      roomId,
      buildGameRoomUpdate(roomId, room, {
        includeWinner: true,
        emptyDiscardAsNull: true,
      }),
    );

    // Emit game completion event if necessary
    if (gameEndedByDeparture) {
      broadcastGameEnd(io, roomId, room.winner);
    }

    console.log(`User ${socket.id} left ${roomId}`);

    return true;
  }

  io.on("connection", (socket) => {
    console.log(`User connected: ${socket.id}`);

    socket.data.gameRoomId = null;

    // =====================
    // JOIN ROOM
    // =====================
    socket.on("join_room", (payload) => {
      const roomId = payload?.roomId;

      // Validate input
      if (!isValidRoomId(roomId)) {
        sendActionError(socket, "join_room", "Room ID is required.");
        return;
      }

      const room = roomState.get(roomId);

      // Validate room admission
      const admissionError = getRoomAdmissionError({
        room,
        roomId,
        playerId: socket.id,
        currentRoomId: socket.data.gameRoomId,
        maxPlayers: numPlayers,
      });

      if (admissionError !== null) {
        if (admissionError.code === "ROOM_FULL") {
          console.log(`${roomId} is full: ${room.players}`);
        }

        sendActionError(socket, "join_room", admissionError.message);
        return;
      }

      // Case 1: Room does not exist → create it
      if (!roomState.has(roomId)) {
        const newRoom = createRoom(socket.id);
        roomState.set(roomId, newRoom);

        socket.join(getGameRoomKey(roomId));
        socket.data.gameRoomId = roomId;

        console.log(`User ${socket.id} joined ${roomId}`);

        newRoom.currentTurn = socket.id;

        // Notify room that a player joined (waiting state)
        broadcastRoomUpdate(io, roomId, buildRoomSummary(roomId, newRoom));

        return;
      }

      // Case 2: Second player joins → start game setup
      room.players.push(socket.id);
      room.gameStatus = "starting";
      socket.join(getGameRoomKey(roomId));
      socket.data.gameRoomId = roomId;

      // Initialize game
      initializeGame(room, shuffleInitialDeck);

      console.log(`User ${socket.id} joined ${roomId}`);

      // Broadcast shared game state to all players
      broadcastRoomUpdate(io, roomId, buildGameRoomUpdate(roomId, room));

      // Send each player their private hand
      for (const playerId of room.players) {
        sendHandUpdate(io, playerId, room.hands[playerId]);
      }
    });

    // =====================
    // LEAVE ROOM
    // =====================
    socket.on("leave_room", (payload) => {
      const roomId = payload?.roomId;

      // Validate input
      if (!isValidRoomId(roomId)) {
        sendActionError(socket, "leave_room", "Room ID is required.");
        return;
      }

      // Validate room existence
      if (!roomState.has(roomId)) {
        sendActionError(socket, "leave_room", "Room not found.");
        return;
      }

      // Attempt to remove the player
      const removed = removePlayerFromRoom(socket, roomId);

      if (!removed) {
        sendActionError(
          socket,
          "leave_room",
          "You are not a member of this room.",
        );
        return;
      }

      // Confirm successful departure
      socket.emit("room_left", {
        roomId,
      });
    });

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

    socket.on("disconnecting", () => {
      console.log(`User disconnecting: ${socket.id}`);

      const roomId = socket.data.gameRoomId;

      if (roomId !== null) {
        removePlayerFromRoom(socket, roomId);
      }
    });
  });

  return {
    app,
    server,
    io,
  };
}

module.exports = { createServer };
