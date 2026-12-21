const assert = require("node:assert/strict");

const {
  createDeterministicTestContext,
  startGame,
  performGameplayAction,
} = require("./fixtures");

const { waitForEvent } = require("./socket");

const { createDefaultGameData } = require("./game-data");

const { assertInitialGameState } = require("./assertions");

async function disconnectAndWait(serverInstance, clientSocket) {
  // Retrieve the corresponding server-side socket.
  const serverSocket = serverInstance.io.sockets.sockets.get(clientSocket.id);

  // Verify that the server-side socket exists.
  assert.ok(serverSocket);

  // Register the server-side disconnection listener.
  const disconnectResponse = waitForEvent(serverSocket, "disconnect");

  // Disconnect the client.
  clientSocket.disconnect();

  // Wait for the server to complete disconnection processing.
  await disconnectResponse;
}

async function completeNumberCardGame(t) {
  // Prepare deterministic game data
  const gameData = createDefaultGameData();

  gameData.expectedHandOne = [
    { color: "red", value: "1" },
    { color: "red", value: "2" },
    { color: "red", value: "3" },
    { color: "red", value: "4" },
    { color: "red", value: "5" },
    { color: "red", value: "6" },
    { color: "red", value: "7" },
  ];

  gameData.initialDiscardCard = {
    color: "red",
    value: "0",
  };

  const expectedDrawnCards = [
    { color: "blue", value: "0" },
    { color: "yellow", value: "9" },
    { color: "green", value: "0" },
    { color: "yellow", value: "0" },
    { color: "blue", value: "1" },
    { color: "green", value: "1" },
  ];

  // Initialize the game
  const { clients } = await createDeterministicTestContext(
    t,
    gameData,
    expectedDrawnCards,
  );

  const [clientOneSocket, clientTwoSocket] = clients;
  const roomId = "room-1";

  const { room, handOne, handTwo } = await startGame(
    clientOneSocket,
    clientTwoSocket,
    roomId,
  );

  // Initial state
  assertInitialGameState({
    gameData,
    room,
    handOne,
    handTwo,
    clientOneSocket,
    clientTwoSocket,
  });

  // Play and validate the first six rounds
  const initialHandSizeOne = gameData.expectedHandOne.length;
  const initialHandSizeTwo = gameData.expectedHandTwo.length;

  const roundsBeforeVictory = initialHandSizeOne - 1;

  for (let i = 0; i < roundsBeforeVictory; i++) {
    const cardToPlay = gameData.expectedHandOne[i];
    const expectedDrawnCard = expectedDrawnCards[i];

    // Player 1 plays a card
    const {
      actingRoom: roomAfterPlayOne,
      otherRoom: roomAfterPlayTwo,
      updatedHand: handAfterPlay,
    } = await performGameplayAction({
      actingSocket: clientOneSocket,
      otherSocket: clientTwoSocket,
      action: "play_card",
      payload: {
        roomId,
        cardPlayed: cardToPlay,
      },
    });

    // Verify Player 1's action
    assert.deepEqual(roomAfterPlayOne, roomAfterPlayTwo);
    assert.equal(roomAfterPlayOne.gameStatus, "in_progress");
    assert.equal(roomAfterPlayOne.currentTurn, clientTwoSocket.id);
    assert.deepEqual(roomAfterPlayOne.topDiscardCard, cardToPlay);
    assert.equal(
      roomAfterPlayOne.playerCardCounts[clientOneSocket.id],
      initialHandSizeOne - (i + 1),
    );
    assert.equal(
      roomAfterPlayOne.playerCardCounts[clientTwoSocket.id],
      initialHandSizeTwo + i,
    );
    assert.equal(handAfterPlay.playerId, clientOneSocket.id);

    const expectedRemainingHandOne = gameData.expectedHandOne.slice(i + 1);
    assert.deepEqual(handAfterPlay.playerHand, expectedRemainingHandOne);
    assert.equal(
      roomAfterPlayOne.playerCardCounts[clientOneSocket.id],
      handAfterPlay.playerHand.length,
    );

    // Player 2 draws a card
    const {
      actingRoom: roomAfterDrawTwo,
      otherRoom: roomAfterDrawOne,
      updatedHand: handAfterDraw,
    } = await performGameplayAction({
      actingSocket: clientTwoSocket,
      otherSocket: clientOneSocket,
      action: "draw_card",
      payload: {
        roomId,
      },
    });

    // Verify Player 2's action
    assert.deepEqual(roomAfterDrawTwo, roomAfterDrawOne);
    assert.equal(roomAfterDrawTwo.gameStatus, "in_progress");
    assert.equal(roomAfterDrawTwo.currentTurn, clientOneSocket.id);
    assert.deepEqual(roomAfterDrawTwo.topDiscardCard, cardToPlay);
    assert.equal(
      roomAfterDrawTwo.playerCardCounts[clientOneSocket.id],
      initialHandSizeOne - (i + 1),
    );
    assert.equal(
      roomAfterDrawTwo.playerCardCounts[clientTwoSocket.id],
      initialHandSizeTwo + (i + 1),
    );
    assert.equal(handAfterDraw.playerId, clientTwoSocket.id);

    const expectedUpdatedHandTwo = [
      ...gameData.expectedHandTwo,
      ...expectedDrawnCards.slice(0, i + 1),
    ];
    assert.deepEqual(handAfterDraw.playerHand, expectedUpdatedHandTwo);
    assert.equal(
      roomAfterDrawTwo.playerCardCounts[clientTwoSocket.id],
      handAfterDraw.playerHand.length,
    );

    assert.deepEqual(handAfterDraw.drawnCards, [expectedDrawnCard]);
  }

  // Play the final card
  const finalCard = gameData.expectedHandOne.at(-1);

  const gameEndResponseOne = waitForEvent(clientOneSocket, "game_end");

  const gameEndResponseTwo = waitForEvent(clientTwoSocket, "game_end");

  const [finalAction, gameEndOne, gameEndTwo] = await Promise.all([
    performGameplayAction({
      actingSocket: clientOneSocket,
      otherSocket: clientTwoSocket,
      action: "play_card",
      payload: {
        roomId,
        cardPlayed: finalCard,
      },
    }),
    gameEndResponseOne,
    gameEndResponseTwo,
  ]);

  const {
    actingRoom: finalRoomOne,
    otherRoom: finalRoomTwo,
    updatedHand: finalHandOne,
  } = finalAction;

  // Return the final game responses
  return {
    gameData,
    expectedDrawnCards,
    clientOneSocket,
    clientTwoSocket,
    roomId,
    finalCard,
    finalRoomOne,
    finalRoomTwo,
    finalHandOne,
    gameEndOne,
    gameEndTwo,
  };
}

module.exports = {
  disconnectAndWait,
  completeNumberCardGame,
};
