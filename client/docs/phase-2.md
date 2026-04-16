# Phase 2: Player Management & Room Constraints

## 🎯 Goal

Manage players within rooms and enforce game constraints.

---

## 🔧 Features Implemented

- Limit rooms to 2 players
- Track players using socket IDs
- Handle player disconnects
- Automatically clean up empty rooms
- Detect disconnect during game

---

## 🧠 Key Concepts

### Player Tracking

- Each player identified by `socket.id`
- Stored in:

  ```js
  room.players = [socketId1, socketId2];
  ```

### Room Capacity

- Maximum of 2 players per room
- Additional join attempts rejected

### Disconnect Handling

- On disconnect:
  - Remove player from room
  - If room empty → delete room
  - If game active → remaining player wins

---

## ⚠️ Challenges

- Keeping room state consistent during disconnects
- Avoiding orphaned rooms
- Handling mid-game exits

---

## ✅ Outcome

- Stable player management system
- Proper room lifecycle handling
- Reliable multiplayer session control
