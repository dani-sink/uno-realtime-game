const { initializeGame } = require("../game/gameState");

const {
  createRoom,
  getRoomAdmissionError,
  prepareRoomDeparture,
  applyRoomDeparture,
} = require("../rooms/roomManager");

const { buildRoomSummary, buildGameRoomUpdate } = require("./payloads");

const {
  getGameRoomKey,
  broadcastRoomUpdate,
  sendHandUpdate,
  broadcastGameEnd,
  sendActionError,
} = require("./broadcasts");

const { isValidRoomId } = require("./validation");

const registerRoomHandlers = ({
  io,
  socket,
  roomState,
  shuffleInitialDeck,
  numPlayers,
}) => {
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

  socket.on("disconnecting", () => {
    console.log(`User disconnecting: ${socket.id}`);

    const roomId = socket.data.gameRoomId;

    if (roomId !== null) {
      removePlayerFromRoom(socket, roomId);
    }
  });
};

module.exports = {
  registerRoomHandlers,
};
