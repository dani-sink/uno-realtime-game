const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");

const numPlayers = 2;

const VALID_COLORS = ["green", "blue", "yellow", "red"];

const createDeck = (colors, numbers, actions) => {
  let fullDeck = [];
  for (const color of colors) {
    for (const num of numbers) {
      // Add duplicates for each number card except 0
      if (num !== "0") {
        fullDeck.push({ color: color, value: num });
      }
      fullDeck.push({ color: color, value: num });
    }

    // Add duplicates for each action card
    for (const action of actions) {
      fullDeck.push({ color: color, value: action });
      fullDeck.push({ color: color, value: action });
    }
  }

  // Add 4 wild cards
  for (let i = 0; i < 4; i++) {
    fullDeck.push({ color: "wild", value: "wild" });
  }
  return fullDeck;
};

// Uses Fisher-Yates shuffling algorithm
const shuffleDeck = (deck) => {
  let shuffledDeck = [...deck];
  for (let i = deck.length - 1; i > 0; i--) {
    let j = Math.floor(Math.random() * (i + 1));
    [shuffledDeck[i], shuffledDeck[j]] = [shuffledDeck[j], shuffledDeck[i]];
  }

  return shuffledDeck;
};

const reshuffleDeckFromDiscard = (room, shuffleRecycledDeck) => {
  // Need at least one top card + one extra card to reshuffle
  if (room.discardPile.length <= 1) {
    return false;
  }

  const topCardIndex = room.discardPile.length - 1;
  const currentTopDiscardCard = room.discardPile[topCardIndex];

  // Everything except the top discard card goes back into the deck
  const restOfDiscardPile = room.discardPile
    .slice(0, topCardIndex)
    .map((card) => {
      // Reset played wild cards back to normal wild cards
      if (card.value === "wild") {
        return {
          color: "wild",
          value: "wild",
        };
      }
      return card;
    });

  room.deck = [...shuffleRecycledDeck(restOfDiscardPile), ...room.deck];
  room.discardPile = [currentTopDiscardCard];
  return true;
};

const getGameRoomKey = (roomId) => `game:${roomId}`;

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

    // Record card counts for each player
    const playerCardCounts = {};

    for (const playerId of room.players) {
      playerCardCounts[playerId] = room.hands[playerId].length;
    }

    // Broadcast updated game state
    io.to(getGameRoomKey(roomId)).emit("room_update", {
      roomId,
      playerList: room.players,
      gameStatus: room.gameStatus,
      currentTurn: room.currentTurn,
      topDiscardCard:
        room.discardPile.length > 0
          ? room.discardPile[room.discardPile.length - 1]
          : null,
      playerCardCounts,
      winner: room.winner,
    });

    // Emit game completion event if necessary
    if (gameEndedByDeparture) {
      io.to(getGameRoomKey(roomId)).emit("game_end", {
        roomId,
        winner: room.winner,
      });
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
        io.to(getGameRoomKey(roomId)).emit("room_update", {
          roomId,
          playerList: room.players,
          gameStatus: room.gameStatus,
          currentTurn: room.currentTurn,
        });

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

      const topDiscardCard = room.discardPile[room.discardPile.length - 1];

      console.log(`User ${socket.id} joined ${roomId}`);

      // Record card counts for each player
      const playerCardCounts = {};
      for (const player_id of room.players) {
        playerCardCounts[player_id] = room.hands[player_id].length;
      }

      // Broadcast shared game state to all players
      io.to(getGameRoomKey(roomId)).emit("room_update", {
        roomId,
        playerList: room.players,
        gameStatus: room.gameStatus,
        currentTurn: room.currentTurn,
        topDiscardCard,
        playerCardCounts,
      });

      // Send each player their private hand
      for (const playerId of room.players) {
        io.to(playerId).emit("hand_update", {
          playerId,
          playerHand: room.hands[playerId],
        });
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
      const currentTopDiscardCard =
        room.discardPile[room.discardPile.length - 1];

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

      const topDiscardCard = room.discardPile[room.discardPile.length - 1];

      // End the game immediately if the player has no cards left
      if (room.hands[playerId].length === 0) {
        room.winner = playerId;
        room.gameStatus = "finished";
        room.currentTurn = null;

        const playerCardCounts = {};
        for (const player_id of room.players) {
          playerCardCounts[player_id] = room.hands[player_id].length;
        }

        io.to(getGameRoomKey(roomId)).emit("room_update", {
          roomId,
          playerList: room.players,
          gameStatus: room.gameStatus,
          currentTurn: room.currentTurn,
          topDiscardCard,
          playerCardCounts,
          winner: room.winner,
        });

        io.to(playerId).emit("hand_update", {
          playerId,
          playerHand: room.hands[playerId],
        });

        io.to(getGameRoomKey(roomId)).emit("game_end", {
          roomId,
          winner: playerId,
        });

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

        io.to(targetPlayerId).emit("hand_update", {
          playerId: targetPlayerId,
          playerHand: room.hands[targetPlayerId],
          drawnCards: [firstDrawnCard, secondDrawnCard],
        });
      }

      // Advance turn
      const nextIndex = (currentIndex + turnSteps) % room.players.length;
      room.currentTurn = room.players[nextIndex];

      // Record card counts for each player
      const playerCardCounts = {};
      for (const player_id of room.players) {
        playerCardCounts[player_id] = room.hands[player_id].length;
      }

      // Broadcast updated shared game state
      io.to(getGameRoomKey(roomId)).emit("room_update", {
        roomId,
        playerList: room.players,
        gameStatus: room.gameStatus,
        currentTurn: room.currentTurn,
        playerCardCounts,
        topDiscardCard,
      });

      // Send updated hand to the acting player
      io.to(playerId).emit("hand_update", {
        playerId,
        playerHand: room.hands[playerId],
      });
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

      const topDiscardCard = room.discardPile[room.discardPile.length - 1];

      // Record card counts for each player
      const playerCardCounts = {};
      for (const player_id of room.players) {
        playerCardCounts[player_id] = room.hands[player_id].length;
      }

      // Broadcast updated game state
      io.to(getGameRoomKey(roomId)).emit("room_update", {
        roomId,
        playerList: room.players,
        gameStatus: room.gameStatus,
        currentTurn: room.currentTurn,
        topDiscardCard,
        playerCardCounts,
      });

      // Send updated hand to acting player
      io.to(playerId).emit("hand_update", {
        playerId,
        playerHand: room.hands[playerId],
        drawnCards: [drawnCard],
      });
    });

    // =====================
    // SEND MESSAGE
    // =====================
    socket.on("send_message", ({ roomId, message }) => {
      const room = roomState.get(roomId);

      // Validate message sending conditions
      if (!room) {
        socket.emit("action_error", {
          action: "send_message",
          message: "Room not found.",
        });
        return;
      }

      if (!message || !message.trim()) {
        socket.emit("action_error", {
          action: "send_message",
          message: "Message cannot be empty.",
        });
        return;
      }

      if (!room.players.includes(socket.id)) {
        socket.emit("action_error", {
          action: "send_message",
          message: "You are not in this room.",
        });
        return;
      }

      console.log(`User ${socket.id} sent: ${message} in ${roomId}`);

      // Broadcast message to all users in the room
      io.to(getGameRoomKey(roomId)).emit("receive_message", {
        roomId,
        message,
        senderId: socket.id,
      });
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
