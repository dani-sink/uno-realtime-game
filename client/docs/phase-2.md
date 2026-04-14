# 🟡 Phase 2 — Room & Player Management

## 🎯 Objective

Manage players within rooms and enforce game constraints.

---

## 🧠 Core Features

- Track players in each room
- Limit rooms to 2 players
- Handle player disconnects
- Keep frontend synced with room state

---

## 📦 Data Structure

roomState = Map()

roomState.get(roomId) = {
players: [socketId1, socketId2]
}

---

## ⚙️ Key Events

### join_room

- Adds player to room if not full
- Emits:
  - room_update
  - action_error (if full)

### room_update

- Broadcasts updated player list

### room_full

- Notifies player if room is full

---

## 🔌 Disconnect Handling

### disconnecting

- Remove player from room
- If no players remain → delete room
- If players remain → update room

---

## 🚀 Outcome

- Rooms capped at 2 players
- Real-time player list updates
- Clean disconnect handling
