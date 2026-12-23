const { createDeck } = require("./deck");

const getPlayerCardCounts = (room) => {
  const playerCardCounts = {};

  for (const playerId of room.players) {
    playerCardCounts[playerId] = room.hands[playerId].length;
  }

  return playerCardCounts;
};

const getTopDiscardCard = (room) => {
  return room.discardPile[room.discardPile.length - 1];
};

const initializeGame = (room, shuffleInitialDeck) => {
  // Create and shuffle deck
  const colors = ["red", "blue", "yellow", "green"];
  const numbers = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
  const actions = ["skip", "draw2"];

  const preparedDeck = shuffleInitialDeck(createDeck(colors, numbers, actions));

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
};

module.exports = {
  getPlayerCardCounts,
  getTopDiscardCard,
  initializeGame,
};
