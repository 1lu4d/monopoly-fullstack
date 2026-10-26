import { randomBytes } from 'node:crypto';
import { MAX_PLAYERS } from '@monopoly/shared';
import { AppError } from '../../common/errors.js';
import * as repo from './rooms.repository.js';

const COLORS = ['red', 'blue', 'green', 'yellow', 'purple', 'orange'];

export async function getRoom(id) {
  const room = await repo.find(id);
  if (!room) throw new AppError(404, 'ROOM_NOT_FOUND');
  return room;
}

export async function createRoom(user) {
  const room = { id: randomBytes(4).toString('hex'), hostId: user.sub, status: 'lobby', players: [] };
  await repo.save(room);
  return joinRoom(room.id, user);
}

export async function joinRoom(id, user) {
  const room = await getRoom(id);
  if (room.players.some((p) => p.id === user.sub)) return room; // rejoin after reconnect
  if (room.status !== 'lobby') throw new AppError(409, 'GAME_STARTED');
  if (room.players.length >= MAX_PLAYERS) throw new AppError(409, 'ROOM_FULL');
  room.players.push({ id: user.sub, name: user.name, color: COLORS[room.players.length] });
  await repo.save(room);
  return room;
}

export async function markStarted(id) {
  const room = await getRoom(id);
  room.status = 'playing';
  await repo.save(room);
}
