const { test } = require("node:test");
const assert = require("node:assert/strict");

const {
  createRoom,
  getRoomAdmissionError,
  prepareRoomDeparture,
  applyRoomDeparture,
} = require("../../server/rooms/roomManager");

// =====================
// TEST FIXTURES
// =====================

const ROOM_ID = "room-1";
const PLAYER_ONE = "player-1";
const PLAYER_TWO = "player-2";

const createActiveRoom = () => {
  return {
    players: [PLAYER_ONE, PLAYER_TWO],
    deck: [{ color: "yellow", value: "3" }],
    hands: {
      [PLAYER_ONE]: [{ color: "red", value: "5" }],
      [PLAYER_TWO]: [{ color: "blue", value: "7" }],
    },
    discardPile: [{ color: "red", value: "2" }],
    currentTurn: PLAYER_ONE,
    gameStatus: "in_progress",
    winner: null,
  };
};

const checkAdmission = (overrides = {}) => {
  return getRoomAdmissionError({
    room: undefined,
    roomId: ROOM_ID,
    playerId: PLAYER_TWO,
    currentRoomId: null,
    maxPlayers: 2,
    ...overrides,
  });
};

// =====================
// ROOM CREATION
// =====================

test("Creates a room with the expected initial state", () => {
  const room = createRoom(PLAYER_ONE);

  assert.deepEqual(room, {
    players: [PLAYER_ONE],
    deck: [],
    hands: {},
    discardPile: [],
    currentTurn: null,
    gameStatus: "waiting",
    winner: null,
  });
});

test("Creates independent room state on successive invocations", () => {
  const firstRoom = createRoom(PLAYER_ONE);
  const secondRoom = createRoom(PLAYER_ONE);

  const originalSecondRoom = structuredClone(secondRoom);

  assert.notStrictEqual(firstRoom, secondRoom);
  assert.notStrictEqual(firstRoom.players, secondRoom.players);
  assert.notStrictEqual(firstRoom.deck, secondRoom.deck);
  assert.notStrictEqual(firstRoom.hands, secondRoom.hands);
  assert.notStrictEqual(firstRoom.discardPile, secondRoom.discardPile);

  firstRoom.players.push(PLAYER_TWO);
  firstRoom.deck.push({ color: "red", value: "5" });
  firstRoom.hands[PLAYER_ONE] = [];
  firstRoom.discardPile.push({ color: "blue", value: "3" });

  assert.deepEqual(secondRoom, originalSecondRoom);
});

// =====================
// ROOM ADMISSION
// =====================

test("Allows admission when the requested room does not exist", () => {
  assert.equal(checkAdmission(), null);
});

test("Allows a new player to join an available waiting room", () => {
  const room = createRoom(PLAYER_ONE);
  const originalRoom = structuredClone(room);

  assert.equal(checkAdmission({ room }), null);

  assert.deepEqual(room, originalRoom);
});

test("Rejects admission when the player belongs to another room", () => {
  const expectedError = {
    code: "ALREADY_IN_ANOTHER_ROOM",
    message: "Leave your current room before joining another room.",
  };

  // Attempt to create a new room.
  assert.deepEqual(
    checkAdmission({
      currentRoomId: "room-2",
    }),
    expectedError,
  );

  // Attempt to join an existing room.
  assert.deepEqual(
    checkAdmission({
      room: createRoom(PLAYER_ONE),
      currentRoomId: "room-2",
    }),
    expectedError,
  );
});

test("Rejects duplicate membership before other room admission restrictions", () => {
  const room = createActiveRoom();

  room.gameStatus = "finished";
  room.winner = PLAYER_ONE;
  room.currentTurn = null;

  const originalRoom = structuredClone(room);

  assert.deepEqual(
    checkAdmission({
      room,
      playerId: PLAYER_ONE,
      currentRoomId: ROOM_ID,
    }),
    {
      code: "ALREADY_IN_ROOM",
      message: "You are already a member of this room.",
    },
  );

  assert.deepEqual(room, originalRoom);
});

test("Rejects admission to a finished room before checking capacity", () => {
  const room = createActiveRoom();

  room.gameStatus = "finished";
  room.winner = PLAYER_ONE;
  room.currentTurn = null;

  const originalRoom = structuredClone(room);

  assert.deepEqual(
    checkAdmission({
      room,
      playerId: "player-3",
    }),
    {
      code: "ROOM_FINISHED",
      message: `Room ${ROOM_ID} is already finished.`,
    },
  );

  assert.deepEqual(room, originalRoom);
});

test("Rejects admission when the room has reached capacity", () => {
  const room = createActiveRoom();
  const originalRoom = structuredClone(room);

  assert.deepEqual(
    checkAdmission({
      room,
      playerId: "player-3",
    }),
    {
      code: "ROOM_FULL",
      message: `Room ${ROOM_ID} is full.`,
    },
  );

  assert.deepEqual(room, originalRoom);
});

// =====================
// DEPARTURE PREPARATION
// =====================

test("Rejects invalid departure requests without modifying room state", () => {
  const room = createActiveRoom();
  const originalRoom = structuredClone(room);

  const invalidDepartures = [
    {
      room: undefined,
      roomId: ROOM_ID,
      playerId: PLAYER_ONE,
      currentRoomId: ROOM_ID,
    },
    {
      room,
      roomId: ROOM_ID,
      playerId: PLAYER_ONE,
      currentRoomId: "room-2",
    },
    {
      room,
      roomId: ROOM_ID,
      playerId: PLAYER_ONE,
      currentRoomId: null,
    },
    {
      room,
      roomId: ROOM_ID,
      playerId: "player-3",
      currentRoomId: ROOM_ID,
    },
  ];

  for (const departure of invalidDepartures) {
    assert.equal(prepareRoomDeparture(departure), null);
    assert.deepEqual(room, originalRoom);
  }
});

test("Prepares a valid room departure without mutating the room", () => {
  const room = createActiveRoom();
  const originalRoom = structuredClone(room);

  const departure = prepareRoomDeparture({
    room,
    roomId: ROOM_ID,
    playerId: PLAYER_ONE,
    currentRoomId: ROOM_ID,
  });

  assert.deepEqual(departure, {
    roomId: ROOM_ID,
    room,
    updatedPlayers: [PLAYER_TWO],
  });

  assert.strictEqual(departure.room, room);
  assert.notStrictEqual(departure.updatedPlayers, room.players);

  assert.deepEqual(room, originalRoom);
});

// =====================
// DEPARTURE EXECUTION
// =====================

test("Deletes an empty room without affecting other rooms", () => {
  const room = createRoom(PLAYER_ONE);
  const otherRoom = createRoom("player-3");

  const originalRoom = structuredClone(room);
  const originalOtherRoom = structuredClone(otherRoom);

  const roomState = new Map([
    [ROOM_ID, room],
    ["room-2", otherRoom],
  ]);

  const result = applyRoomDeparture(roomState, {
    roomId: ROOM_ID,
    room,
    updatedPlayers: [],
  });

  assert.deepEqual(result, {
    roomDeleted: true,
    gameEndedByDeparture: false,
  });

  assert.equal(roomState.has(ROOM_ID), false);
  assert.equal(roomState.size, 1);

  assert.strictEqual(roomState.get("room-2"), otherRoom);
  assert.deepEqual(otherRoom, originalOtherRoom);
  assert.deepEqual(room, originalRoom);
});

test("Finishes an active game when a player leaves and declares the remaining player the winner", () => {
  const room = createActiveRoom();
  const originalRoom = structuredClone(room);

  const roomState = new Map([[ROOM_ID, room]]);

  const result = applyRoomDeparture(roomState, {
    roomId: ROOM_ID,
    room,
    updatedPlayers: [PLAYER_TWO],
  });

  assert.deepEqual(result, {
    roomDeleted: false,
    gameEndedByDeparture: true,
  });

  assert.strictEqual(roomState.get(ROOM_ID), room);

  assert.deepEqual(room, {
    ...originalRoom,
    players: [PLAYER_TWO],
    gameStatus: "finished",
    currentTurn: null,
    winner: PLAYER_TWO,
  });
});

test("Preserves the original winner when a player leaves a finished game", () => {
  const room = createActiveRoom();

  room.gameStatus = "finished";
  room.currentTurn = null;
  room.winner = PLAYER_ONE;
  room.hands[PLAYER_ONE] = [];

  const originalRoom = structuredClone(room);

  const roomState = new Map([[ROOM_ID, room]]);

  const result = applyRoomDeparture(roomState, {
    roomId: ROOM_ID,
    room,
    updatedPlayers: [PLAYER_TWO],
  });

  assert.deepEqual(result, {
    roomDeleted: false,
    gameEndedByDeparture: false,
  });

  assert.strictEqual(roomState.get(ROOM_ID), room);

  assert.deepEqual(room, {
    ...originalRoom,
    players: [PLAYER_TWO],
  });
});
