# Phase 1 — Socket Connection & Room System

## Overview

This phase established the real-time communication layer and basic multiplayer structure using Socket.IO.

The goal was to enable:

- Persistent client-server connections
- Multi-user communication
- Room-based isolation for games

---

## 🎯 Goal

Establish real-time communication between clients and implement a basic room system.

---

## 🔧 Features Implemented

- Socket.IO server setup
- Client connection and disconnection handling
- Room creation and joining
- Basic messaging system (for testing)
- Room state tracking using a `Map`

---

## 🧠 Key Concepts

### WebSocket Communication

- Used Socket.IO for real-time bidirectional communication
- Maintains persistent connections between client and server
- Enables instant updates across players

---

### Room Management

- Each room identified by a unique `roomId`
- Stored in memory using a `Map`:

```js
roomId -> { players: [] }
```

- Ensures separation between different game sessions

---

> **Historical note:** The messaging events documented below were
> implemented during Phase 1 and subsequently removed during repository
> stabilization. They are no longer supported by the current application.

### Event Flow

#### Client → Server

- `join_room`
- `send_message`

#### Server → Client

- `receive_message`
- `room_update`

---

## ⚠️ Challenges

- Ensuring players are correctly assigned to rooms
- Preventing duplicate or invalid joins
- Handling proper cleanup on disconnect

---

## ✅ Outcome

- Established a stable real-time communication layer
- Verified multi-client connectivity
- Created the foundation for all multiplayer gameplay features

---
