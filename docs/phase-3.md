# Phase 3 — Core Game Logic (Backend)

## Overview

This phase implemented the complete Uno game engine on the backend.

The server became fully responsible for:

- Game state management
- Rule enforcement
- Turn progression

---

## 🎯 Goal

Implement full Uno game logic on the backend.

---

## 🔧 Features Implemented

- Deck generation
- Fisher-Yates shuffle algorithm
- Card dealing (7 cards per player)
- Discard pile initialization
- Turn-based system

---

## 🎮 Gameplay Rules

- Match by **color**
- Match by **value**
- Play **wild cards**
- Draw card ends turn
- Skip skips opponent’s turn
- Draw 2:
  - Opponent draws 2 cards
  - Opponent loses turn

---

## 🧠 Key Concepts

### Server-Authoritative Logic

- All validation handled on backend
- Prevents cheating and invalid actions
- Ensures consistent game state across clients

---

### Game State Structure

```js
room = {
  players,
  deck,
  hands,
  discardPile,
  currentTurn,
  gameStatus,
  winner,
};
```

---

### Validation Checks

- Correct player turn
- Card exists in player’s hand
- Valid move (color/value/wild)
- Deck availability

---

## 🔁 Deck Reshuffling

When deck is empty:

- Reuse discard pile (except top card)
- Reset wild card colors if needed
- Shuffle and continue game

---

## 🏁 Win Condition

- Player wins when hand is empty
- Game status set to `finished`
- Winner broadcast to clients

---

## ⚠️ Challenges

- Handling edge cases (empty deck, invalid plays)
- Maintaining consistent state across socket events
- Implementing action cards correctly

---

## ✅ Outcome

- Fully functional Uno game engine
- Robust validation and rule enforcement
- Backend ready for real-time frontend integration

---
