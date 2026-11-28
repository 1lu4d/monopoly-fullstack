import { C2S, S2C } from '@monopoly/shared';
import { handle } from '../../sockets/handle.js';
import { AppError } from '../../common/errors.js';
import * as service from './chat.service.js';

// Stores a system message ("X joined", "game started") and shows it to the whole room.
export async function announce(io, roomId, key, params) {
  io.to(roomId).emit(S2C.CHAT_MESSAGE, await service.system(roomId, key, params));
}

export function registerChatHandlers(io, socket) {
  socket.on(C2S.CHAT_SEND, handle(async ({ text }) => {
    const roomId = socket.data.roomId;
    if (!roomId) throw new AppError(400, 'NOT_IN_ROOM');
    io.to(roomId).emit(S2C.CHAT_MESSAGE, await service.send(roomId, socket.data.user, text));
  }));
}
