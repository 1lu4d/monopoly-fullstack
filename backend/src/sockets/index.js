import { Server } from 'socket.io';
import { config } from '../config/index.js';
import { verifyToken } from '../modules/auth/auth.tokens.js';
import { registerRoomHandlers, initRoomPresence } from '../modules/rooms/rooms.handlers.js';
import { registerChatHandlers } from '../modules/chat/chat.handlers.js';
import { registerGameHandlers, initGameBroadcast } from '../modules/game/game.handlers.js';

export function createSocketServer(httpServer) {
  // a dead connection is noticed after at most pingInterval + pingTimeout (default would be 45 s)
  const io = new Server(httpServer, { cors: { origin: config.clientOrigin }, pingInterval: 10_000, pingTimeout: 8_000 });

  initGameBroadcast(io);
  initRoomPresence(io);

  io.use((socket, next) => {
    try {
      socket.data.user = verifyToken(socket.handshake.auth.token);
      next();
    } catch {
      next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket) => {
    registerRoomHandlers(io, socket);
    registerChatHandlers(io, socket);
    registerGameHandlers(io, socket); // add new feature handlers here
  });
  return io;
}
