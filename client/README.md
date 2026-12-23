# Real-Time Multiplayer Uno Game

> **Historical documentation:** This document records earlier development
> phases of the project. The experimental room messaging functionality
> (`send_message` and `receive_message`) was subsequently removed during
> repository stabilization because it was unused by the frontend.
> In-game chat is not currently supported.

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

# 🟢 Phase 3 — Game Logic (UNO Core Mechanics)

## 🎯 Objective

Implement core UNO gameplay mechanics on the server, including:

- Game setup (deck, hands, turns)
- Card play validation
- Turn system
- Special cards (Skip, Draw 2, Wild)
- Win condition
- Deck reshuffling
- Disconnect handling

---

## 🧠 Game State Structure

Each room maintains its own game state using a Map:

roomState = {
roomId: {
players: [],
deck: [],
hands: {},
discardPile: [],
currentTurn: null,
gameStatus: "waiting" | "starting" | "in_progress" | "finished",
winner: null
}
}

---

## 🎮 Game Setup (on 2nd player join)

Steps:

1. Create and shuffle deck
2. Initialize player hands
3. Deal 7 cards to each player
4. Place one card in discard pile
5. Set first player’s turn
6. Start game

Events Emitted:

- room_update → shared game state
- hand_update → private player hands

---

## 🃏 Play Card (play_card)

### Validations

- Room exists
- Game is in progress
- It is the player’s turn
- Player owns the card
- Move is valid:
  - Same color OR
  - Same value OR
  - Wild card

---

## 🟡 Wild Card Support

Player must provide chosenColor

Stored as:

{
color: chosenColor,
value: "wild",
originalColor: "wild"
}

---

## 🔵 Special Cards

Skip:

- Skips next player's turn

Draw 2:

- Next player draws 2 cards
- Turn skips them

turnSteps = 2

---

## 🔄 Turn System

const nextIndex = (currentIndex + turnSteps) % room.players.length;
room.currentTurn = room.players[nextIndex];

---

## 🏆 Win Condition

If a player has no cards left:

room.winner = playerId;
room.gameStatus = "finished";

Events:

- room_update
- game_end

---

## 🧩 Draw Card (draw_card)

Flow:

1. Validate state
2. Reshuffle deck if empty
3. Draw one card
4. Add to player hand
5. Advance turn

---

## 🔁 Deck Reshuffling

When deck is empty:

Logic:

- Keep top discard card
- Move rest into deck
- Reset wild cards
- Shuffle

const reshuffleDeckFromDiscard = (room) => {
if (room.discardPile.length <= 1) return false;

const topCard = room.discardPile.at(-1);

const rest = room.discardPile
.slice(0, -1)
.map(card =>
card.value === "wild"
? { color: "wild", value: "wild" }
: card
);

room.deck = shuffleDeck(rest);
room.discardPile = [topCard];

return true;
};

---

## 💬 Messaging System (Historical)

During this development phase, the server supported messages
within a room. This functionality has since been removed.

socket.on("send_message", ...)

Validation:

- Room exists
- Message is not empty
- Player belongs to room

---

## ❌ Error Handling

All invalid actions emit:

socket.emit("action_error", {
action: "play_card",
message: "Reason..."
});

Covered Cases:

- Invalid move
- Wrong turn
- Missing card
- Empty deck
- Invalid wild color

---

## 🔌 Disconnect Handling

Behavior:

- Remove player from room
- Delete room if empty

If game is active and 1 player remains:

room.gameStatus = "finished";
room.winner = remainingPlayer;
room.currentTurn = null;

Events:

- room_update
- game_end

---

## 📡 Event Summary

room_update → Broadcast → Shared game state  
hand_update → Private → Player hand updates  
game_end → Broadcast → Game finished  
action_error → Private → Invalid action  
receive_message → Broadcast → Chat message

---

## 🚀 Outcome

By the end of Phase 3, you have:

- Fully functional multiplayer UNO backend
- Real-time gameplay with Socket.IO
- Turn-based logic with validation
- Special card mechanics
- Deck lifecycle management
- Clean error handling
- Robust disconnect handling

---
