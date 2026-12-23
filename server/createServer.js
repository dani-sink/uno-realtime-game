const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");

const { shuffleDeck } = require("./game/deck");
const { registerSocketHandlers } = require("./socket/registerHandlers");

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

  // roomId -> room state
  const roomState = new Map();

  registerSocketHandlers({
    io,
    roomState,
    shuffleInitialDeck,
    shuffleRecycledDeck,
    numPlayers,
  });

  return {
    app,
    server,
    io,
  };
}

module.exports = { createServer };
