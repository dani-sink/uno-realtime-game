import { io } from 'socket.io-client';

const URL = 'http://localhost:3002';

console.log("Creating socket...");

export const socket = io(URL);