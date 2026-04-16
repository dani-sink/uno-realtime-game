# Phase 3: Core Game Logic (Backend)

## 🎯 Goal

Implement full Uno game logic on the backend.

---

## 🔧 Features Implemented

- Deck generation
- Fisher-Yates shuffle
- Card dealing (7 cards per player)
- Discard pile initialization
- Turn-based system

---

## 🎮 Gameplay Rules

- Match by **color**
- Match by **value**
- Play **wild cards**
- Draw card ends turn
- Skip skips opponent
- Draw 2:
  - opponent draws 2
  - opponent loses turn

---

## 🧠 Key Concepts

### Server-Authoritative Logic

- All validation handled on backend
- Prevents cheating and ensures consistency

### State Structure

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

### Validation Checks

- Correct turn
- Card exists in hand
- Valid move (color/value/wild)
- Deck availability

---

## 🔁 Deck Reshuffling

- When deck is empty:
  - reuse discard pile (except top card)
  - reset wild cards

---

## 🏁 Win Condition

- Player with 0 cards wins immediately
- Game status → `finished`

---

## ⚠️ Challenges

- Handling edge cases (empty deck, invalid moves)
- Maintaining consistent state across events
- Implementing action cards correctly

---

## ✅ Outcome

- Fully functional Uno game engine
- Robust validation and state handling
- Ready for frontend integration
