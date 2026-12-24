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

const findCardIndex = (hand, cardPlayed) => {
  return hand.findIndex(
    (card) =>
      card.color === cardPlayed.color && card.value === cardPlayed.value,
  );
};

const getPlayerAtOffset = (room, playerId, offset = 1) => {
  const currentIndex = room.players.findIndex((id) => id === playerId);

  const nextIndex = (currentIndex + offset) % room.players.length;

  return room.players[nextIndex];
};

const advanceTurn = (room, playerId, turnSteps = 1) => {
  room.currentTurn = getPlayerAtOffset(room, playerId, turnSteps);
};

const finishGame = (room, winnerId) => {
  room.winner = winnerId;
  room.gameStatus = "finished";
  room.currentTurn = null;
};

module.exports = {
  getPlayerCardCounts,
  getTopDiscardCard,
  initializeGame,
  findCardIndex,
  getPlayerAtOffset,
  advanceTurn,
  finishGame,
};
