# Phase 4: Frontend Integration (React)

## 🎯 Goal

Build a React frontend that interacts with the backend in real-time.

---

## 🔧 Features Implemented

- Socket connection from client
- Room join UI
- Real-time game state rendering
- Player hand display
- Discard pile display
- Turn indicator

---

## 🎮 Interactions

- Click card → `play_card`
- Draw button → `draw_card`
- Wild card → opens color picker
- Choose color → sends `chosenColor`

---

## 🧠 Key Concepts

### Event-Based State

Frontend listens to:

- `room_update` → shared state
- `hand_update` → player hand
- `game_end` → winner
- `action_error` → errors

### State Separation

- Shared state (`roomData`)
- Private state (`hand`)
- UI state (wild picker, errors)

### Server-Driven UI

- UI updates only from backend events
- No client-side game logic

---

## ⚠️ Challenges

- Handling async updates
- Avoiding infinite re-renders
- Managing UI vs game state
- Synchronizing multiple clients

---

## ✅ Outcome

- Fully playable frontend
- Real-time synchronization between players
- Complete gameplay loop implemented
