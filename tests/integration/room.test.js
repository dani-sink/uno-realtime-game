const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  createTestContext,
  joinRoom,
  startGame,
} = require("../helpers/fixtures");
const { waitForEvent } = require("../helpers/socket");

test("First player joins a room successfully", async (t) => {
  // Arrange
  const { clients } = await createTestContext(t, 1);
  const [clientSocket] = clients;
  const roomId = "room-1";

  // Act
  const room = await joinRoom(clientSocket, roomId);

  // Assert
  assert.equal(room.roomId, roomId);
  assert.deepEqual(room.playerList, [clientSocket.id]);
  assert.equal(room.gameStatus, "waiting");
  assert.equal(room.currentTurn, clientSocket.id);
});

test("Second player joins and starts the game", async (t) => {
  // Arrange
  const { clients } = await createTestContext(t);
  const [clientOneSocket, clientTwoSocket] = clients;
  const roomId = "room-1";

  const room = await joinRoom(clientOneSocket, roomId);

  // Act
  const responseOne = waitForEvent(clientOneSocket, "room_update");
  const responseTwo = waitForEvent(clientTwoSocket, "room_update");

  clientTwoSocket.emit("join_room", { roomId });

  const [roomOne, roomTwo] = await Promise.all([responseOne, responseTwo]);

  // Assert
  assert.equal(room.roomId, roomId);
  assert.equal(room.gameStatus, "waiting");
  assert.deepEqual(roomOne, roomTwo);
  assert.equal(roomOne.roomId, roomId);
  assert.deepEqual(roomOne.playerList, [
    clientOneSocket.id,
    clientTwoSocket.id,
  ]);
  assert.equal(roomOne.gameStatus, "in_progress");
  assert.equal(roomOne.currentTurn, clientOneSocket.id);
  assert.ok(roomOne.topDiscardCard);
});

test("Both players receive seven cards when the game starts", async (t) => {
  // Arrange
  const { clients } = await createTestContext(t);
  const [clientOneSocket, clientTwoSocket] = clients;
  const roomId = "room-1";

  await joinRoom(clientOneSocket, roomId);

  // Act
  const roomResponse = waitForEvent(clientOneSocket, "room_update");
  const handResponseOne = waitForEvent(clientOneSocket, "hand_update");
  const handResponseTwo = waitForEvent(clientTwoSocket, "hand_update");

  clientTwoSocket.emit("join_room", { roomId });
  const [room, handOne, handTwo] = await Promise.all([
    roomResponse,
    handResponseOne,
    handResponseTwo,
  ]);

  // Assert
  const playerHandSize = 7;
  const playerOneHand = handOne.playerHand;
  const playerOneId = handOne.playerId;
  const playerTwoHand = handTwo.playerHand;
  const playerTwoId = handTwo.playerId;
  const colors = ["red", "blue", "yellow", "green", "wild"];
  const numbers = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
  const actions = ["skip", "draw2"];
  const possibleValues = numbers.concat(actions, ["wild"]);

  const assertValidCard = (card) => {
    assert.strictEqual(typeof card.color, "string");
    assert.ok(colors.includes(card.color));

    assert.strictEqual(typeof card.value, "string");
    assert.ok(possibleValues.includes(card.value));

    assert.equal(card.color === "wild", card.value === "wild");
  };

  assert.equal(playerOneId, clientOneSocket.id);
  assert.equal(playerTwoId, clientTwoSocket.id);

  assert.ok(Array.isArray(playerOneHand));
  assert.equal(playerOneHand.length, playerHandSize);
  assert.ok(Array.isArray(playerTwoHand));
  assert.equal(playerTwoHand.length, playerHandSize);

  assert.equal(room.playerCardCounts[clientOneSocket.id], playerOneHand.length);
  assert.equal(room.playerCardCounts[clientTwoSocket.id], playerTwoHand.length);

  playerOneHand.forEach(assertValidCard);
  playerTwoHand.forEach(assertValidCard);
});

test("Rejects a third player when the room is full", async (t) => {
  // Arrange
  const { clients } = await createTestContext(t, 3);
  const [clientOneSocket, clientTwoSocket, clientThreeSocket] = clients;
  const roomId = "room-1";

  const { room } = await startGame(clientOneSocket, clientTwoSocket, roomId);

  // Act
  const rejectionResponse = waitForEvent(clientThreeSocket, "action_error");

  clientThreeSocket.emit("join_room", { roomId });

  const roomError = await rejectionResponse;

  // Assert
  const errorMsg = `Room ${roomId} is full.`;

  assert.equal(room.playerList.length, 2);
  assert.equal(room.gameStatus, "in_progress");
  assert.equal(roomError.action, "join_room");
  assert.equal(roomError.message, errorMsg);
  assert.equal(clientThreeSocket.connected, true);
});
