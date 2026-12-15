const { createServer } = require("../../server/createServer");
const { startServer } = require("./server");
const { connectClient, waitForEvent } = require("./socket");

async function createTestContext(t, clientCount = 2, serverOptions = {}) {
  // Create server instance
  const serverInstance = createServer(serverOptions);

  // Initialize an empty clients array
  const clients = [];

  // Register cleanup
  t.after(async () => {
    clients.forEach((clientSocket) => {
      clientSocket?.disconnect();
    });
    await serverInstance.io.close();
  });

  // Start server and retrieve port
  const port = await startServer(serverInstance.server);

  // Connect the requested number of clients
  for (let i = 0; i < clientCount; ++i) {
    clients.push(await connectClient(port));
  }

  // Return the test context
  return {
    serverInstance,
    port,
    clients,
  };
}

function joinRoom(socket, roomId) {
  // Register the event listener
  const response = waitForEvent(socket, "room_update");

  // Emit the join request
  socket.emit("join_room", { roomId });

  // Return the response Promise
  return response;
}

async function startGame(clientOneSocket, clientTwoSocket, roomId) {
  // Have the first player join the room
  await joinRoom(clientOneSocket, roomId);

  // Register the three event listeners
  const roomResponse = waitForEvent(clientOneSocket, "room_update");
  const handResponseOne = waitForEvent(clientOneSocket, "hand_update");
  const handResponseTwo = waitForEvent(clientTwoSocket, "hand_update");

  // Have the second player join the room
  clientTwoSocket.emit("join_room", { roomId });

  // Await all three responses
  const [room, handOne, handTwo] = await Promise.all([
    roomResponse,
    handResponseOne,
    handResponseTwo,
  ]);

  // Return the game state and hand payloads
  return {
    room,
    handOne,
    handTwo,
  };
}

module.exports = { createTestContext, joinRoom, startGame };
