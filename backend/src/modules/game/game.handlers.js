import { z } from 'zod';
import { ACTIONS, C2S, S2C } from '@monopoly/shared';
import { AppError } from '../../common/errors.js';
import { handle } from '../../sockets/handle.js';
import { announce } from '../chat/chat.handlers.js';
import * as lifecycle from '../lifecycle/lifecycle.service.js';
import { emitRoom } from '../rooms/rooms.handlers.js';
import { broadcast } from './game.broadcast.js';
import * as service from './game.service.js';

const tradeSide = z.object({
  cash: z.number().int().nonnegative(),
  tiles: z.array(z.number().int().nonnegative()).max(40),
  jailCards: z.number().int().nonnegative().max(10).optional(),
});
const tradeIdPayload = z.object({ tradeId: z.number().int().positive() });

const actionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal(ACTIONS.TRADE_CREATE),
    payload: z.object({ toId: z.string().min(1), offer: tradeSide, request: tradeSide }),
  }),
  z.object({
    type: z.literal(ACTIONS.TRADE_COUNTER),
    payload: z.object({ tradeId: z.number().int().positive(), offer: tradeSide, request: tradeSide }),
  }),
  z.object({ type: z.literal(ACTIONS.TRADE_ACCEPT), payload: tradeIdPayload }),
  z.object({ type: z.literal(ACTIONS.TRADE_DECLINE), payload: tradeIdPayload }),
  z.object({ type: z.literal(ACTIONS.TRADE_CANCEL), payload: tradeIdPayload }),
  z.object({ type: z.literal(ACTIONS.START_AUCTION) }),
  z.object({ type: z.literal(ACTIONS.AUCTION_PASS) }),
  z.object({
    type: z.literal(ACTIONS.AUCTION_BID),
    payload: z.object({ raise: z.number().int().positive() }),
  }),
  z.object({ type: z.literal(ACTIONS.START) }),
  z.object({ type: z.literal(ACTIONS.ROLL_DICE) }),
  z.object({ type: z.literal(ACTIONS.END_TURN) }),
  z.object({ type: z.literal(ACTIONS.PAY_JAIL_FINE) }),
  z.object({ type: z.literal(ACTIONS.USE_JAIL_CARD) }),
  z.object({ type: z.literal(ACTIONS.DECLARE_BANKRUPTCY) }),
  z.object({
    type: z.literal(ACTIONS.BUY_ASSET),
    payload: z.object({ tileId: z.number().int().nonnegative() }),
  }),
  z.object({
    type: z.literal(ACTIONS.SELL_ASSET),
    payload: z.object({ tileId: z.number().int().nonnegative() }),
  }),
  z.object({
    type: z.literal(ACTIONS.BUILD),
    payload: z.object({ tileId: z.number().int().nonnegative() }),
  }),
  z.object({
    type: z.literal(ACTIONS.SELL_BUILDING),
    payload: z.object({ tileId: z.number().int().nonnegative() }),
  }),
]);

// Lets the service push changes it makes on its own (the auction timer running out).
export function initGameBroadcast(io) {
  service.setNotifier((roomId, state, events) => {
    broadcast(io, roomId, state, events).catch((error) => console.error('broadcast failed', error));
  });
}

export function registerGameHandlers(io, socket) {
  socket.on(C2S.GAME_ACTION, handle(async (msg) => {
    const { roomId, user } = socket.data;
    if (!roomId) throw new AppError(400, 'NOT_IN_ROOM');
    const parsed = actionSchema.safeParse(msg);
    if (!parsed.success) throw new AppError(400, 'BAD_ACTION');

    const run = () => service.dispatch(roomId, user.sub, parsed.data);
    // starting holds the room lock: nobody may sit down or leave while the game is being created
    const isStart = parsed.data.type === ACTIONS.START;
    const { state, events } = isStart ? await lifecycle.startGame(roomId, run) : await run();

    await broadcast(io, roomId, state, events);
    if (isStart) await announce(io, roomId, 'game_started', {});
    // a bankrupt player loses their seat: they can only watch from now on
    for (const event of events) {
      if (event.type === 'BANKRUPT') await emitRoom(io, roomId, await lifecycle.eliminate(roomId, event.playerId));
    }
  }));
}
