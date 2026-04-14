# 🔄 Project Handoff

## 🎮 Project

Real-time 2-player Uno game

---

## 🛠 Tech Stack

- Frontend: React (Vite)
- Backend: Node.js + Express
- Real-time: Socket.IO
- State: In-memory Map (roomState)

---

## ✅ Completed

### Phase 1

- Socket connection
- Room joining
- Messaging

### Phase 2

- Player tracking
- Room limits (2 players)
- Disconnect handling

### Phase 3

- Game setup (deck, hands, turns)
- play_card logic
- draw_card logic
- Skip + Draw2 mechanics
- Wild card + color selection
- Deck reshuffling
- Win condition
- Game end handling

---

## 🎯 Rules (Simplified Uno)

- 2 players only
- Match color OR value OR wild
- draw_card ends turn
- skip skips next player
- draw2 makes next player draw 2 + skip
- wild requires chosenColor
- disconnect during game → remaining player wins

---

## 📍 Current State

- Backend is fully functional
- Game loop is complete
- Ready for frontend integration

---

## 🔜 Next Step (Phase 4)

Frontend:

- Render player hand
- Render discard pile
- Play card UI
- Draw button
- Turn indicator
- Wild color picker
- Game end screen

---

## 🧩 Notes

- Uses Socket.IO rooms for isolation
- Uses Map for room state
- Private vs shared events handled separately
- Designed for easy expansion (more players, more rules)
