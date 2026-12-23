function startServer(httpServer) {
  return new Promise((resolve, reject) => {
    httpServer.once("error", reject);

    httpServer.listen(0, "127.0.0.1", () => {
      httpServer.off("error", reject);
      resolve(httpServer.address().port);
    });
  });
}

module.exports = { startServer };
