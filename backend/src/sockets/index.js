import { Server } from 'socket.io';
import { config } from '../config/index.js';
import { verifyToken } from '../modules/auth/auth.tokens.js';
import { registerRoomHandlers } from '../modules/rooms/rooms.handlers.js';
import { registerGameHandlers, initGameBroadcast } from '../modules/game/game.handlers.js';

export function createSocketServer(httpServer) {
  const io = new Server(httpServer, { cors: { origin: config.clientOrigin } });

  initGameBroadcast(io);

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
    registerGameHandlers(io, socket); // add new feature handlers here
  });
  return io;
}
