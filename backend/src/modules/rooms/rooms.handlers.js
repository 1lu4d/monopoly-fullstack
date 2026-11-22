import { C2S, S2C } from '@monopoly/shared'
import { handle } from '../../sockets/handle.js'
import * as gameService from '../game/game.service.js'
import * as service from './rooms.service.js'

export function registerRoomHandlers(io, socket) {
  socket.on(
    C2S.ROOM_JOIN,
    handle(async ({ roomId }) => {
      const room = await service.joinRoom(roomId, socket.data.user)
      socket.data.roomId = roomId
      await socket.join(roomId)
      io.to(roomId).emit(S2C.ROOM_STATE, room)
      const game = await gameService.getPublicState(
        roomId,
        socket.data.user.sub
      )
      if (game) socket.emit(S2C.GAME_STATE, game)
      return room
    })
  )
}
