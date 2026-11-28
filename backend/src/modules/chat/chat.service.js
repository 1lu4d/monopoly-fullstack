import { randomUUID } from 'node:crypto';
import { CHAT_MAX_LENGTH } from '@monopoly/shared';
import { AppError } from '../../common/errors.js';
import * as rooms from '../rooms/rooms.service.js';
import * as repo from './chat.repository.js';

// Messages:  { id, at, kind: 'user',   userId, name, color, text }
//            { id, at, kind: 'system', key, params }   <- text is made by the client (locales)
const MIN_INTERVAL_MS = 1000; // anti-spam: one message per second per player
const lastSent = new Map(); // "room:user" -> time of the last message

const tooFast = (roomId, userId, now) => {
  const key = `${roomId}:${userId}`;
  if (now - (lastSent.get(key) ?? 0) < MIN_INTERVAL_MS) return true;
  lastSent.set(key, now);
  if (lastSent.size > 2000) {
    for (const [k, at] of lastSent) if (now - at > MIN_INTERVAL_MS) lastSent.delete(k);
  }
  return false;
};

export const history = (roomId) => repo.history(roomId);

export async function send(roomId, user, text, now = Date.now()) {
  const room = await rooms.getRoom(roomId);
  const player = room.players.find((p) => p.id === user.sub);
  if (!player) throw new AppError(403, 'NOT_IN_ROOM');
  const clean = typeof text === 'string' ? text.trim() : '';
  if (!clean) throw new AppError(422, 'CHAT_EMPTY');
  if (clean.length > CHAT_MAX_LENGTH) throw new AppError(422, 'CHAT_TOO_LONG');
  if (tooFast(roomId, user.sub, now)) throw new AppError(429, 'CHAT_RATE_LIMITED');
  const message = { id: randomUUID(), at: now, kind: 'user', userId: player.id, name: player.name, color: player.color, text: clean };
  await repo.append(roomId, message);
  return message;
}

export async function system(roomId, key, params = {}, now = Date.now()) {
  const message = { id: randomUUID(), at: now, kind: 'system', key, params };
  await repo.append(roomId, message);
  return message;
}
