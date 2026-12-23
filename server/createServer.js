const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");
const {
  createDeck,
  shuffleDeck,
  reshuffleDeckFromDiscard,
} = require("./game/deck");
const { getTopDiscardCard } = require("./game/gameState");
const { buildRoomSummary, buildGameRoomUpdate } = require("./socket/payloads");
const {
  getGameRoomKey,
  broadcastRoomUpdate,
  sendHandUpdate,
  broadcastGameEnd,
} = require("./socket/broadcasts");

const numPlayers = 2;

const VALID_COLORS = ["green", "blue", "yellow", "red"];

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
    // Validate membership
    const room = roomState.get(roomId);

    if (
      !room ||
      socket.data.gameRoomId !== roomId ||
      !room.players.includes(socket.id)
    ) {
      return false;
    }

    // Remove the player
    const updatedPlayers = room.players.filter((id) => id !== socket.id);

    // Remove Socket.IO room membership
    socket.leave(getGameRoomKey(roomId));

    // Clear tracked membership
    socket.data.gameRoomId = null;

    // Delete empty room if necessary
    if (updatedPlayers.length === 0) {
      roomState.delete(roomId);
      console.log(`Room ${roomId} deleted`);
      return true;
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
      if (typeof roomId !== "string" || !roomId.trim()) {
        socket.emit("action_error", {
          action: "join_room",
          message: "Room ID is required.",
        });
        return;
      }

      // Prevent simultaneous membership in multiple game rooms
      if (
        socket.data.gameRoomId !== null &&
        socket.data.gameRoomId !== roomId
      ) {
        socket.emit("action_error", {
          action: "join_room",
          message: "Leave your current room before joining another room.",
        });
        return;
      }

      // Case 1: Room does not exist → create it
      if (!roomState.has(roomId)) {
        roomState.set(roomId, {
          players: [socket.id],
          deck: [],
          hands: {},
          discardPile: [],
          currentTurn: null,
          gameStatus: "waiting",
          winner: null,
        });

        socket.join(getGameRoomKey(roomId));
        socket.data.gameRoomId = roomId;

        console.log(`User ${socket.id} joined ${roomId}`);

        const room = roomState.get(roomId);
        room.currentTurn = socket.id;

        // Notify room that a player joined (waiting state)
        broadcastRoomUpdate(io, roomId, buildRoomSummary(roomId, room));

        return;
      }

      // Case 2: Room exists
      const room = roomState.get(roomId);

      // Prevent duplicate room membership
      if (room.players.includes(socket.id)) {
        socket.emit("action_error", {
          action: "join_room",
          message: "You are already a member of this room.",
        });
        return;
      }

      // Prevent joining a completed game
      if (room.gameStatus === "finished") {
        socket.emit("action_error", {
          action: "join_room",
          message: `Room ${roomId} is already finished.`,
        });
        return;
      }

      // Prevent overfilling room
      if (room.players.length >= numPlayers) {
        console.log(`${roomId} is full: ${room.players}`);

        socket.emit("action_error", {
          action: "join_room",
          message: `Room ${roomId} is full.`,
        });
        return;
      }

      // Second player joins → start game setup
      room.players.push(socket.id);
      room.gameStatus = "starting";
      socket.join(getGameRoomKey(roomId));
      socket.data.gameRoomId = roomId;

      // =====================
      // GAME SETUP
      // =====================

      // Create and shuffle deck
      const colors = ["red", "blue", "yellow", "green"];
      const numbers = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
      const actions = ["skip", "draw2"];

      const preparedDeck = shuffleInitialDeck(
        createDeck(colors, numbers, actions),
      );
      room.deck = [...preparedDeck];

      // Initialize hands
      for (const playerId of room.players) {
        room.hands[playerId] = [];
      }

      // Deal 7 cards to each player (round-robin)
      for (let i = 0; i < 7; i++) {
        for (const playerId of room.players) {
          room.hands[playerId].push(room.deck.pop());
        }
      }

      // Initialize discard pile and turn
      room.discardPile.push(room.deck.pop());
      room.currentTurn = room.players[0];
      room.gameStatus = "in_progress";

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
      if (typeof roomId !== "string" || !roomId.trim()) {
        socket.emit("action_error", {
          action: "leave_room",
          message: "Room ID is required.",
        });
        return;
      }

      // Validate room existence
      if (!roomState.has(roomId)) {
        socket.emit("action_error", {
          action: "leave_room",
          message: "Room not found.",
        });
        return;
      }

      // Attempt to remove the player
      const removed = removePlayerFromRoom(socket, roomId);

      if (!removed) {
        socket.emit("action_error", {
          action: "leave_room",
          message: "You are not a member of this room.",
        });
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
      if (typeof roomId !== "string" || !roomId.trim()) {
        socket.emit("action_error", {
          action: "play_card",
          message: "Room ID is required.",
        });
        return;
      }

      const playerId = socket.id;
      const room = roomState.get(roomId);

      // Validate room and game state
      if (!room) {
        socket.emit("action_error", {
          action: "play_card",
          message: "Room not found.",
        });
        return;
      }

      // Ensure the requesting player belongs to the room.
      if (!room.players.includes(playerId)) {
        socket.emit("action_error", {
          action: "play_card",
          message: "You are not a member of this room.",
        });
        return;
      }

      if (room.gameStatus !== "in_progress") {
        socket.emit("action_error", {
          action: "play_card",
          message: "Game is not active.",
        });
        return;
      }

      if (room.currentTurn !== playerId) {
        socket.emit("action_error", {
          action: "play_card",
          message: "It is not your turn.",
        });
        return;
      }

      if (!room.hands[playerId]) {
        socket.emit("action_error", {
          action: "play_card",
          message: "Player hand not found.",
        });
        return;
      }

      // Validate the submitted card structure
      if (
        !cardPlayed ||
        typeof cardPlayed !== "object" ||
        Array.isArray(cardPlayed) ||
        typeof cardPlayed.color !== "string" ||
        !cardPlayed.color.trim() ||
        typeof cardPlayed.value !== "string" ||
        !cardPlayed.value.trim()
      ) {
        socket.emit("action_error", {
          action: "play_card",
          message: "Invalid card payload.",
        });
        return;
      }

      // Ensure the player actually has the selected card
      const cardIndex = room.hands[playerId].findIndex(
        (card) =>
          card.color === cardPlayed.color && card.value === cardPlayed.value,
      );

      if (cardIndex === -1) {
        socket.emit("action_error", {
          action: "play_card",
          message: "Card not found in hand.",
        });
        return;
      }

      // Retrieve the authoritative card from the player's hand
      const selectedCard = room.hands[playerId][cardIndex];

      // Validate move against the current top discard card
      const currentTopDiscardCard = getTopDiscardCard(room);

      const moveIsValid =
        selectedCard.color === currentTopDiscardCard.color ||
        selectedCard.value === currentTopDiscardCard.value ||
        selectedCard.color === "wild";

      if (!moveIsValid) {
        socket.emit("action_error", {
          action: "play_card",
          message: "Invalid move. Card must match color, value, or be wild.",
        });
        return;
      }

      // Determine whether this valid move will end the game
      const isFinalCard = room.hands[playerId].length === 1;

      // Validate draw2 availability only if the game will continue
      if (
        !isFinalCard &&
        selectedCard.value === "draw2" &&
        room.deck.length < 2
      ) {
        const recyclableCardCount = Math.max(0, room.discardPile.length - 1);

        const availableCardCount = room.deck.length + recyclableCardCount;

        if (availableCardCount < 2) {
          socket.emit("action_error", {
            action: "play_card",
            message: "Not enough cards left in the deck for draw2.",
          });
          return;
        }

        reshuffleDeckFromDiscard(room, shuffleRecycledDeck);
      }

      let playedDiscardCard = selectedCard;

      if (selectedCard.color === "wild") {
        if (!chosenColor) {
          socket.emit("action_error", {
            action: "play_card",
            message: "No color chosen for wild card.",
          });
          return;
        }
        if (!VALID_COLORS.includes(chosenColor)) {
          socket.emit("action_error", {
            action: "play_card",
            message: "Invalid color choice for wild card.",
          });
          return;
        }

        playedDiscardCard = {
          color: chosenColor,
          value: "wild",
          originalColor: "wild",
        };
      }

      // Apply the played card
      room.hands[playerId].splice(cardIndex, 1);
      room.discardPile.push(playedDiscardCard);

      // End the game immediately if the player has no cards left
      if (room.hands[playerId].length === 0) {
        room.winner = playerId;
        room.gameStatus = "finished";
        room.currentTurn = null;

        broadcastRoomUpdate(
          io,
          roomId,
          buildGameRoomUpdate(roomId, room, {
            includeWinner: true,
          }),
        );

        sendHandUpdate(io, playerId, room.hands[playerId]);

        broadcastGameEnd(io, roomId, playerId);

        return;
      }

      // Determine how many turn positions to advance
      let turnSteps = 1;
      if (selectedCard.value === "skip" || selectedCard.value === "draw2") {
        turnSteps = 2;
      }

      const currentIndex = room.players.findIndex((id) => id === playerId);

      // Apply draw2 effect to the next player before advancing turn
      if (selectedCard.value === "draw2") {
        const targetPlayerIndex = (currentIndex + 1) % room.players.length;
        const targetPlayerId = room.players[targetPlayerIndex];

        const firstDrawnCard = room.deck.pop();
        const secondDrawnCard = room.deck.pop();

        room.hands[targetPlayerId].push(firstDrawnCard, secondDrawnCard);

        sendHandUpdate(io, targetPlayerId, room.hands[targetPlayerId], [
          firstDrawnCard,
          secondDrawnCard,
        ]);
      }

      // Advance turn
      const nextIndex = (currentIndex + turnSteps) % room.players.length;
      room.currentTurn = room.players[nextIndex];

      // Broadcast updated shared game state
      broadcastRoomUpdate(io, roomId, buildGameRoomUpdate(roomId, room));

      // Send updated hand to the acting player
      sendHandUpdate(io, playerId, room.hands[playerId]);
    });

    // =====================
    // DRAW CARD
    // =====================
    socket.on("draw_card", (payload) => {
      const roomId = payload?.roomId;

      // Validate room ID
      if (typeof roomId !== "string" || !roomId.trim()) {
        socket.emit("action_error", {
          action: "draw_card",
          message: "Room ID is required.",
        });
        return;
      }

      const playerId = socket.id;
      const room = roomState.get(roomId);

      // Validate game state
      if (!room) {
        socket.emit("action_error", {
          action: "draw_card",
          message: "Room not found.",
        });
        return;
      }

      // Ensure the requesting player belongs to the room.
      if (!room.players.includes(playerId)) {
        socket.emit("action_error", {
          action: "draw_card",
          message: "You are not a member of this room.",
        });
        return;
      }

      // Game must be in progress first
      if (room.gameStatus !== "in_progress") {
        socket.emit("action_error", {
          action: "draw_card",
          message: "Game is not active.",
        });
        return;
      }

      if (room.currentTurn !== playerId) {
        socket.emit("action_error", {
          action: "draw_card",
          message: "It is not your turn.",
        });
        return;
      }

      if (!room.hands[playerId]) {
        socket.emit("action_error", {
          action: "draw_card",
          message: "Player hand not found.",
        });
        return;
      }

      if (room.deck.length <= 0) {
        const reshuffled = reshuffleDeckFromDiscard(room, shuffleRecycledDeck);

        if (!reshuffled) {
          socket.emit("action_error", {
            action: "draw_card",
            message: "Deck is empty and cannot be reshuffled",
          });
          return;
        }
      }

      // Apply move: remove one card from the deck
      const drawnCard = room.deck.pop();
      // Add it to player hand
      room.hands[playerId].push(drawnCard);

      // Advance turn to next player
      const currentIndex = room.players.findIndex((id) => id === playerId);
      const nextIndex = (currentIndex + 1) % room.players.length;
      room.currentTurn = room.players[nextIndex];

      // Broadcast updated game state
      broadcastRoomUpdate(io, roomId, buildGameRoomUpdate(roomId, room));

      // Send updated hand to acting player
      sendHandUpdate(io, playerId, room.hands[playerId], [drawnCard]);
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
