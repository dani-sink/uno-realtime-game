# Phase 4 — Frontend Integration (React)

## Overview

This phase connected the React frontend to the backend and enabled real-time gameplay interaction.

Focus:

- Socket communication
- State synchronization
- UI rendering

---

## 🎯 Goal

Build a React frontend that interacts with the backend in real time.

---

## 🔧 Features Implemented

- Socket connection from client
- Room join interface
- Real-time game state rendering
- Player hand display
- Discard pile display
- Turn indicator

---

## 🎮 Interactions

- Click card → emits `play_card`
- Draw button → emits `draw_card`
- Wild card → opens color picker
- Color selection → sends `chosenColor`

---

## 🧠 Key Concepts

### Event-Based State

Frontend listens to backend events:

- `room_update` → shared game state
- `hand_update` → player’s hand
- `game_end` → winner announcement
- `action_error` → validation errors

---

### State Separation

- Shared state → `roomData`
- Private state → `hand`
- UI state → wild picker, errors, connection status

---

### Server-Driven UI

- UI updates only from backend events
- No client-side game logic duplication
- Ensures single source of truth

---

## ⚠️ Challenges

- Handling asynchronous socket updates
- Avoiding infinite re-renders (React lifecycle issues)
- Managing separation between UI and game logic
- Synchronizing multiple clients in real time

---

## ✅ Outcome

- Fully playable frontend interface
- Real-time synchronization between players
- Complete gameplay loop (join → play → win)

---
