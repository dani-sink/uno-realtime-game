const { createServer } = require("../../server/createServer");
const { startServer } = require("./server");
const { connectClient, waitForEvent } = require("./socket");
const { arrangeDeck, alternateArrays } = require("./deck");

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

async function createDeterministicTestContext(
  t,
  gameData,
  upcomingCards = [],
  serverOptions = {},
) {
  // Extract the game data.
  const { expectedHandOne, expectedHandTwo, initialDiscardCard } = gameData;

  // Construct the deterministic drawing order.
  const drawOrder = [
    ...alternateArrays(expectedHandOne, expectedHandTwo),
    initialDiscardCard,
    ...upcomingCards,
  ];

  // Create and return the test context.
  return createTestContext(t, 2, {
    ...serverOptions,
    shuffleInitialDeck: (deck) => arrangeDeck(deck, drawOrder),
  });
}

async function performGameplayAction({
  actingSocket,
  otherSocket,
  action,
  payload,
}) {
  // Register the acting client's shared state listener.
  const sharedResponseOne = waitForEvent(actingSocket, "room_update");

  // Register the other client's shared state listener.
  const sharedResponseTwo = waitForEvent(otherSocket, "room_update");

  // Register the acting client's private hand listener.
  const privateResponseOne = waitForEvent(actingSocket, "hand_update");

  // Emit the gameplay action.
  actingSocket.emit(action, payload);

  // Collect all three responses.
  const [actingRoom, otherRoom, updatedHand] = await Promise.all([
    sharedResponseOne,
    sharedResponseTwo,
    privateResponseOne,
  ]);

  // Return the received payloads.
  return {
    actingRoom,
    otherRoom,
    updatedHand,
  };
}

async function createTwoRoomTestContext(t, gameData, upcomingCards = []) {
  // Construct the deterministic drawing order.
  const { expectedHandOne, expectedHandTwo, initialDiscardCard } = gameData;

  const drawOrder = [
    ...alternateArrays(expectedHandOne, expectedHandTwo),
    initialDiscardCard,
    ...upcomingCards,
  ];

  // Create the test context with four clients.
  const { clients } = await createTestContext(t, 4, {
    shuffleInitialDeck: (deck) => arrangeDeck(deck, drawOrder),
  });

  const [
    clientOneSocket,
    clientTwoSocket,
    clientThreeSocket,
    clientFourSocket,
  ] = clients;

  const roomIdA = "room-a";
  const roomIdB = "room-b";

  // Initialize both games.
  const gameA = await startGame(clientOneSocket, clientTwoSocket, roomIdA);
  const gameB = await startGame(clientThreeSocket, clientFourSocket, roomIdB);

  // Return the initialized context.
  return {
    clients,
    gameA: {
      roomId: roomIdA,
      ...gameA,
    },
    gameB: {
      roomId: roomIdB,
      ...gameB,
    },
  };
}

module.exports = {
  createTestContext,
  createDeterministicTestContext,
  joinRoom,
  startGame,
  performGameplayAction,
  createTwoRoomTestContext,
};
