# 🟢 Phase 3 — Game Logic (UNO Core Mechanics)

## 🎯 Objective

Implement core UNO gameplay mechanics on the server.

---

## 🧠 Game State

roomState = {
roomId: {
players: [],
deck: [],
hands: {},
discardPile: [],
currentTurn: null,
gameStatus: "waiting" | "starting" | "in_progress" | "finished",
winner: null
}
}

---

## 🎮 Game Setup

- Create deck
- Shuffle deck
- Deal 7 cards to each player
- Initialize discard pile
- Set first turn
- Start game

---

## 🃏 Play Card

### Validations

- Room exists
- Game is active
- Correct turn
- Player owns card
- Move is valid

---

## 🟡 Wild Card

- Requires chosenColor
- Stored as:

{
color: chosenColor,
value: "wild",
originalColor: "wild"
}

---

## 🔵 Special Cards

Skip:

- Skip next player's turn

Draw 2:

- Next player draws 2 cards
- Turn skips them

---

## 🔄 Turn Logic

const nextIndex = (currentIndex + turnSteps) % room.players.length;

---

## 🏆 Win Condition

- Player reaches 0 cards
- Game ends
- Winner is set

---

## 🧩 Draw Card

- Draw 1 card
- Add to hand
- Turn passes

---

## 🔁 Deck Reshuffling

- Keep top discard
- Move rest into deck
- Reset wild cards
- Shuffle

---

## 💬 Messaging

- Players can chat in room
- Validates message and membership

---

## ❌ Error Handling

All invalid actions emit:

socket.emit("action_error", {
action,
message
});

---

## 🔌 Disconnect Handling

- Remove player
- Delete empty room
- If game active and 1 player remains:
  - End game
  - Declare winner

---

## 📡 Events

- room_update
- hand_update
- game_end
- action_error
- receive_message

---

## 🚀 Outcome

- Fully working multiplayer UNO backend
- Turn-based gameplay
- Special cards supported
- Reshuffling system
- Robust error handling
- Clean disconnect logic
