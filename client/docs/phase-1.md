# 🔵 Phase 1 — Socket Setup & Basic Messaging

## 🎯 Objective

Set up real-time communication using Socket.IO and enable basic messaging between clients.

---

## 🧠 Core Features

- Client connects to server via Socket.IO
- Users can join rooms
- Users can send messages within a room
- Messages are broadcast to all users in the same room

---

## ⚙️ Key Events

### join_room

- User joins a specific room
- Socket joins using: socket.join(roomId)

### send_message

- User sends a message to a room
- Server broadcasts message to all users in that room

### receive_message

- Clients receive messages in real-time

---

## 📡 Event Flow

Client → join_room → Server  
Client → send_message → Server → broadcast → Clients

---

## 🚀 Outcome

- Working Socket.IO connection
- Room-based communication
- Real-time messaging system
