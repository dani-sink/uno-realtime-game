# Phase 1: Socket Connection & Room System

## 🎯 Goal

Establish real-time communication between clients and implement a basic room system.

---

## 🔧 Features Implemented

- Socket.IO server setup
- Client connection and disconnection handling
- Room creation and joining
- Basic messaging system for testing
- Room state tracking using a Map

---

## 🧠 Key Concepts

### WebSocket Communication

- Used Socket.IO for real-time bidirectional communication
- Clients connect to the server and maintain persistent connections

### Room Management

- Each room identified by a `roomId`
- Stored in a `Map`:

  ```js
  roomId -> { players: [] }
  ```

### Event Flow

#### Client → Server

- `join_room`
- `send_message`

#### Server → Client

- `receive_message`
- `room_update`

---

## ⚠️ Challenges

- Ensuring players are correctly added to rooms
- Preventing duplicate or invalid room joins
- Handling disconnect cleanup

---

## ✅ Outcome

- Successfully created a real-time communication layer
- Verified multi-client connectivity
- Established the foundation for multiplayer gameplay
