# Real-Time Multiplayer Uno Game

## Overview

Short description of the project

# 🚀 Phase 1 — Real-Time Messaging Foundation

## 🎯 Goal

Build a real-time communication system where multiple clients can join a room and receive synchronized messages using WebSockets.

---

## 🏗️ What Was Built

- Established a client–server architecture using React (Vite) and Node.js (Express)
- Integrated Socket.IO for real-time, bidirectional communication
- Implemented room-based messaging
- Enabled live message broadcasting to all users in a room
- Built a simple UI for joining rooms and sending messages

---

## ⚙️ Tech Stack

- **Frontend:** React (Vite)
- **Backend:** Node.js + Express
- **Real-time:** Socket.IO

---

## 🔌 Core Features

### 1. WebSocket Connection

- Client connects to server using Socket.IO
- Server assigns a unique `socket.id` to each user

### 2. Room System

- Users can join a room by ID
- Messages are scoped to a specific room

### 3. Event-Driven Communication

**Client → Server**

- `join_room`
- `send_message`

**Server → Clients**

- `receive_message`

---

## 🔁 Event Flow

Client emits → Server receives → Server broadcasts → Clients update UI

---

## 🧪 Testing

### Test 1 — Real-Time Messaging

1. Open two browser tabs
2. Join the same room (e.g., `room1`)
3. Send a message from one tab

✅ Expected:

- Both tabs display the message instantly

---

### Test 2 — Room Isolation

1. Tab 1 joins `room1`
2. Tab 2 joins `room2`
3. Send messages in each tab

✅ Expected:

- Messages only appear within their respective rooms

---

## 🧠 Key Concepts Learned

- WebSockets vs HTTP (persistent vs request-response)
- Event-driven architecture with Socket.IO
- Room-based communication for isolating sessions
- Server as the source of truth
- Real-time UI updates using React state and effects

---

## ⚠️ Challenges & Fixes

- Fixed missing `socket.io-client` installation in frontend
- Resolved Socket.IO 404 connection issue
- Learned correct usage of:
  - `socket.emit(...)` for sending events
  - `socket.on(...)` for receiving events
- Implemented proper cleanup of listeners using `useEffect`

---

## ✅ Outcome

Successfully built a real-time messaging system where multiple clients can:

- Join the same room
- Send messages
- Receive synchronized updates instantly

---

# 🚀 Phase 2 — Room & Player Management

## 🎯 Goal

Extend the real-time system by introducing server-side room state, enabling the backend to track players, enforce room limits, and manage session lifecycle.

---

## 🏗️ What Was Built

- Added a shared room state using a `Map`
- Stored player socket IDs per room
- Enforced a maximum of 2 players per room
- Broadcasted room updates to all clients in the same room
- Implemented full-room rejection with client feedback
- Handled player removal on disconnect
- Automatically deleted empty rooms

---

## ⚙️ Tech Stack

- **Frontend:** React (Vite)
- **Backend:** Node.js + Express
- **Real-time:** Socket.IO

---

## 🔌 Core Features

### 1. Server-Side Room State

- Rooms are stored in a `Map`
- Each room contains a `players` array
- Player count and room status are derived from array length

---

### 2. Controlled Room Joining

- First player creates the room
- Second player joins successfully
- Third player is rejected
- Rejected users receive a `room_full` event

---

### 3. Real-Time Player Synchronization

- Server broadcasts `room_update` to all clients in the room
- Clients update their UI to reflect current players

---

### 4. Disconnect Handling

- Server listens for `disconnecting`
- Removes user from all joined rooms
- Updates remaining players in real time
- Deletes room if no players remain

---

## 🔁 Event Flow

Client joins → Server validates → Server updates state → Server broadcasts → Clients update UI

---

## 🧪 Testing

### Test 1 — Room Join

1. Open two tabs
2. Join the same room

✅ Expected:

- Both tabs show the same two players

---

### Test 2 — Room Limit

1. Open three tabs
2. All try to join the same room

✅ Expected:

- First two join successfully
- Third receives "Room is Full!"

---

### Test 3 — Disconnect Handling

1. Two players join a room
2. One closes their tab

✅ Expected:

- Remaining player updates to show only one player

---

### Test 4 — Room Cleanup

1. Last player leaves room

✅ Expected:

- Room is removed from server state

---

## 🧠 Key Concepts Learned

- Server-authoritative state management
- Shared application state across connections
- Room synchronization using event broadcasting
- Handling lifecycle events (`connect`, `disconnecting`)
- Designing scalable data structures for multiplayer systems

---

## ⚠️ Challenges & Fixes

- Fixed incorrect player count logic (`numPlayers++`)
- Removed redundant state (`numPlayers`, `isFull`)
- Corrected condition precedence bug (`!length < 2`)
- Ensured proper event broadcasting using `io.to(roomId)`
- Avoided fragile room detection by iterating `socket.rooms`
- Implemented proper listener cleanup in React

---

## ✅ Outcome

The server now fully manages multiplayer room sessions by:

- Tracking players
- Enforcing room limits
- Synchronizing state across clients
- Cleaning up sessions on disconnect

---

## 🚀 Next Step

➡️ Phase 3 — Game State Management

- Create game state per room (deck, hands, turns)
- Synchronize gameplay actions
- Implement turn-based logic
- Handle win conditions
