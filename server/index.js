const { createServer } = require("./createServer");

const { server } = createServer();

const port = 3002;

server.listen(port, () => {
  console.log(`Listening on port ${port}`);
});
