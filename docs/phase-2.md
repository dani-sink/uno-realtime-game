# Phase 2 — Player Management & Room Constraints

## Overview

This phase introduced player tracking and enforced constraints required for a 2-player Uno game.

The backend became responsible for:

- Managing players within rooms
- Enforcing room limits
- Handling disconnect scenarios

---

## 🎯 Goal

Manage players within rooms and enforce game constraints.

---

## 🔧 Features Implemented

- Limit rooms to 2 players
- Track players using `socket.id`
- Handle player disconnects
- Automatically clean up empty rooms
- Detect disconnects during active games

---

## 🧠 Key Concepts

### Player Tracking

- Each player uniquely identified by `socket.id`
- Stored in room structure:

```js
room.players = [socketId1, socketId2];
```

---

### Room Capacity

- Maximum of 2 players per room
- Additional join attempts are rejected
- Ensures consistent 1v1 gameplay

---

### Disconnect Handling

On disconnect:

- Remove player from room
- If room becomes empty → delete room
- If game is active → remaining player wins

---

## ⚠️ Challenges

- Keeping room state consistent during disconnects
- Preventing orphaned or stale rooms
- Handling mid-game exits without breaking game flow

---

## ✅ Outcome

- Reliable player management system
- Proper room lifecycle handling
- Stable multiplayer session control

---
