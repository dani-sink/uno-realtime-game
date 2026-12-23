const { io } = require("socket.io-client");

function connectClient(port, timeout = 2000) {
  const socket = io(`http://127.0.0.1:${port}`, {
    autoConnect: false,
    reconnection: false,
    forceNew: true,
  });
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      socket.off("connect", successfulConnectHandler);
      socket.off("connect_error", errorConnectHandler);
    };

    const successfulConnectHandler = () => {
      cleanup();
      resolve(socket);
    };

    const errorConnectHandler = (error) => {
      cleanup();
      socket.disconnect();
      reject(error);
    };

    const timeoutHandler = () => {
      cleanup();
      socket.disconnect();
      reject(new Error(`Connection timed out after ${timeout} ms`));
    };

    const timer = setTimeout(timeoutHandler, timeout);
    socket.once("connect", successfulConnectHandler);
    socket.once("connect_error", errorConnectHandler);

    socket.connect();
  });
}

function waitForEvent(socket, eventName, timeout = 2000) {
  return new Promise((resolve, reject) => {
    const handler = (payload) => {
      clearTimeout(timer);
      resolve(payload);
    };

    const timeoutHandler = () => {
      socket.off(eventName, handler);
      reject(new Error(`'${eventName}' event never arrived`));
    };

    const timer = setTimeout(timeoutHandler, timeout);
    socket.once(eventName, handler);
  });
}

function collectSocketEvents(t, socket, eventNames) {
  // Initialize the event collections.
  const events = {};

  for (const eventName of eventNames) {
    events[eventName] = [];

    const listener = (payload) => {
      events[eventName].push(payload);
    };

    // Register a listener for each event.
    socket.on(eventName, listener);

    // Register listener cleanup.
    t.after(() => {
      socket.off(eventName, listener);
    });
  }

  // Return the event collections.
  return events;
}

module.exports = { waitForEvent, connectClient, collectSocketEvents };
