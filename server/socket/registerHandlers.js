const { registerRoomHandlers } = require("./roomHandlers");
const { registerGameplayHandlers } = require("./gameplayHandlers");

const registerSocketHandlers = ({
  io,
  roomState,
  shuffleInitialDeck,
  shuffleRecycledDeck,
  numPlayers,
}) => {
  io.on("connection", (socket) => {
    console.log(`User connected: ${socket.id}`);

    socket.data.gameRoomId = null;

    registerRoomHandlers({
      io,
      socket,
      roomState,
      shuffleInitialDeck,
      numPlayers,
    });

    registerGameplayHandlers({
      io,
      socket,
      roomState,
      shuffleRecycledDeck,
    });
  });
};

module.exports = {
  registerSocketHandlers,
};
