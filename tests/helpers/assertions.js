const assert = require("node:assert/strict");
const { waitForEvent } = require("./socket");

function assertInitialGameState({
  gameData,
  room,
  handOne,
  handTwo,
  clientOneSocket,
  clientTwoSocket,
}) {
  // Extract expected game data.
  const { expectedHandOne, expectedHandTwo, initialDiscardCard } = gameData;

  // Verify private hands.
  assert.deepEqual(handOne.playerHand, expectedHandOne);
  assert.deepEqual(handTwo.playerHand, expectedHandTwo);

  // Verify initial discard.
  assert.deepEqual(room.topDiscardCard, initialDiscardCard);

  // Verify current turn.
  assert.equal(room.currentTurn, clientOneSocket.id);

  // Verify shared card counts.
  assert.equal(
    room.playerCardCounts[clientOneSocket.id],
    expectedHandOne.length,
  );
  assert.equal(
    room.playerCardCounts[clientTwoSocket.id],
    expectedHandTwo.length,
  );
}

async function assertActionRejected({
  clientSocket,
  action,
  payload,
  expectedMessage,
}) {
  // Register the error listener.
  const errorResponse = waitForEvent(clientSocket, "action_error");

  // Emit the requested action.
  clientSocket.emit(action, payload);

  // Await the error response.
  const error = await errorResponse;

  // Construct the expected error object.
  const expectedError = {
    action,
    message: expectedMessage,
  };

  // Verify the error response.
  assert.deepEqual(error, expectedError);

  // Verify that the client remains connected.
  assert.equal(clientSocket.connected, true);
}

function assertRecoveryState({
  roomId,
  room,
  updatedRoomOne,
  updatedRoomTwo,
  updatedHand,
  clientOneSocket,
  clientTwoSocket,
}) {
  // Verify shared state synchronization.
  assert.deepEqual(updatedRoomOne, updatedRoomTwo);

  // Verify room identity and membership.
  assert.equal(updatedRoomOne.roomId, roomId);

  // Verify player list
  assert.deepEqual(updatedRoomOne.playerList, [
    clientOneSocket.id,
    clientTwoSocket.id,
  ]);

  // Verify game status and turn advancement.
  assert.equal(updatedRoomOne.gameStatus, "in_progress");
  assert.equal(updatedRoomOne.currentTurn, clientTwoSocket.id);

  // Verify the opponent's unchanged card count.
  assert.equal(
    updatedRoomOne.playerCardCounts[clientTwoSocket.id],
    room.playerCardCounts[clientTwoSocket.id],
  );

  // Verify private hand ownership.
  assert.equal(updatedHand.playerId, clientOneSocket.id);

  // Verify shared and private card count consistency.
  assert.equal(
    updatedRoomOne.playerCardCounts[clientOneSocket.id],
    updatedHand.playerHand.length,
  );
}

function assertNumberCardRecovery({
  roomId,
  room,
  handOne,
  updatedRoomOne,
  updatedRoomTwo,
  updatedHand,
  clientOneSocket,
  clientTwoSocket,
  expectedHandOne,
  validPlayCard,
}) {
  // Verify common recovery state.
  assertRecoveryState({
    roomId,
    room,
    updatedRoomOne,
    updatedRoomTwo,
    updatedHand,
    clientOneSocket,
    clientTwoSocket,
  });

  // Verify card count reduction.
  assert.equal(
    updatedRoomOne.playerCardCounts[clientOneSocket.id],
    room.playerCardCounts[clientOneSocket.id] - 1,
  );

  // Verify the updated discard.
  assert.deepEqual(updatedRoomOne.topDiscardCard, validPlayCard);

  // Verify private hand size reduction.
  assert.equal(updatedHand.playerHand.length, handOne.playerHand.length - 1);

  // Construct the expected remaining hand.
  const indexToRemove = expectedHandOne.findIndex(
    (card) =>
      card.color === validPlayCard.color && card.value === validPlayCard.value,
  );

  assert.notEqual(indexToRemove, -1);

  const expectedUpdatedHand = [
    ...expectedHandOne.slice(0, indexToRemove),
    ...expectedHandOne.slice(indexToRemove + 1),
  ];

  // Verify the exact remaining hand.
  assert.deepEqual(updatedHand.playerHand, expectedUpdatedHand);
}

function assertDrawCardRecovery({
  roomId,
  room,
  handOne,
  updatedRoomOne,
  updatedRoomTwo,
  updatedHand,
  clientOneSocket,
  clientTwoSocket,
  expectedHandOne,
  initialDiscardCard,
  expectedDrawnCard,
}) {
  // Verify common recovery state.
  assertRecoveryState({
    roomId,
    room,
    updatedRoomOne,
    updatedRoomTwo,
    updatedHand,
    clientOneSocket,
    clientTwoSocket,
  });

  // Verify card count increase.
  assert.equal(
    updatedRoomOne.playerCardCounts[clientOneSocket.id],
    room.playerCardCounts[clientOneSocket.id] + 1,
  );

  // Verify discard preservation.
  assert.deepEqual(updatedRoomOne.topDiscardCard, initialDiscardCard);

  // Verify private hand size increase.
  assert.equal(updatedHand.playerHand.length, handOne.playerHand.length + 1);

  // Verify the drawn card payload.
  assert.ok(Array.isArray(updatedHand.drawnCards));
  assert.equal(updatedHand.drawnCards.length, 1);

  const drawnCard = updatedHand.drawnCards[0];
  assert.deepEqual(drawnCard, expectedDrawnCard);

  // Verify the exact updated hand.
  assert.deepEqual(updatedHand.playerHand, [
    ...expectedHandOne,
    expectedDrawnCard,
  ]);
}

function assertWaitingRoomState({ room, roomId, clientSocket }) {
  // Construct the expected waiting-room payload.
  const expectedRoomPayload = {
    roomId,
    playerList: [clientSocket.id],
    gameStatus: "waiting",
    currentTurn: clientSocket.id,
  };

  // Verify the complete room state.
  assert.deepEqual(room, expectedRoomPayload);
}

function assertGameInitialization({
  gameData,
  roomId,
  updatedRoomOne,
  updatedRoomTwo,
  updatedHandOne,
  updatedHandTwo,
  clientOneSocket,
  clientTwoSocket,
}) {
  // Reuse initial game state assertions.
  assertInitialGameState({
    gameData,
    room: updatedRoomOne,
    handOne: updatedHandOne,
    handTwo: updatedHandTwo,
    clientOneSocket,
    clientTwoSocket,
  });

  // Verify the shared room updates.
  assert.deepEqual(updatedRoomOne, updatedRoomTwo);

  // Verify room identity and membership.
  assert.equal(updatedRoomOne.roomId, roomId);
  assert.deepEqual(updatedRoomOne.playerList, [
    clientOneSocket.id,
    clientTwoSocket.id,
  ]);

  // Verify game status.
  assert.equal(updatedRoomOne.gameStatus, "in_progress");

  // Verify the initial seven-card distribution.
  const initialNumCards = 7;

  assert.equal(
    updatedRoomOne.playerCardCounts[clientOneSocket.id],
    initialNumCards,
  );

  assert.equal(
    updatedRoomOne.playerCardCounts[clientTwoSocket.id],
    initialNumCards,
  );

  // Verify private hand ownership.
  assert.equal(updatedHandOne.playerId, clientOneSocket.id);
  assert.equal(updatedHandTwo.playerId, clientTwoSocket.id);

  // Verify public and private card count consistency.
  assert.equal(
    updatedRoomOne.playerCardCounts[clientOneSocket.id],
    updatedHandOne.playerHand.length,
  );

  assert.equal(
    updatedRoomOne.playerCardCounts[clientTwoSocket.id],
    updatedHandTwo.playerHand.length,
  );

  // Verify both client connections.
  assert.equal(clientOneSocket.connected, true);
  assert.equal(clientTwoSocket.connected, true);
}

module.exports = {
  assertInitialGameState,
  assertActionRejected,
  assertNumberCardRecovery,
  assertDrawCardRecovery,
  assertWaitingRoomState,
  assertGameInitialization,
};
