import { randomBytes } from 'node:crypto';
import { DEFAULT_SETTINGS, SETTINGS_OPTIONS, isValidOption } from '@monopoly/shared';
import { AppError } from '../../common/errors.js';
import * as repo from './rooms.repository.js';

const COLORS = ['red', 'blue', 'green', 'yellow', 'purple', 'orange'];

// room = { id, hostId, status: 'lobby' | 'playing', players: [{ id, name, color }],
//          settings: { ...rules, maxPlayers }, banned: [userId] }
// Rooms created before settings existed get the defaults when they are read.
const withDefaults = (room) => ({
  ...room,
  settings: { ...DEFAULT_SETTINGS, ...room.settings },
  banned: room.banned ?? [],
});

export async function getRoom(id) {
  const room = await repo.find(id);
  if (!room) throw new AppError(404, 'ROOM_NOT_FOUND');
  return withDefaults(room);
}

export async function createRoom(user) {
  const room = {
    id: randomBytes(4).toString('hex'),
    hostId: user.sub,
    status: 'lobby',
    players: [],
    settings: { ...DEFAULT_SETTINGS },
    banned: [],
  };
  await repo.save(room);
  return joinRoom(room.id, user);
}

// -> { room, added }: added is true when the player was not in the room yet
export async function enterRoom(id, user) {
  const room = await getRoom(id);
  if (room.players.some((p) => p.id === user.sub)) return { room, added: false }; // rejoin after reconnect
  if (room.banned.includes(user.sub)) throw new AppError(403, 'KICKED');
  if (room.status !== 'lobby') throw new AppError(409, 'GAME_STARTED');
  if (room.players.length >= room.settings.maxPlayers) throw new AppError(409, 'ROOM_FULL');
  const color = COLORS.find((c) => !room.players.some((p) => p.color === c)) ?? COLORS[0];
  room.players.push({ id: user.sub, name: user.name, color });
  await repo.save(room);
  return { room, added: true };
}

export const joinRoom = async (id, user) => (await enterRoom(id, user)).room;

function assertHost(room, userId) {
  if (room.hostId !== userId) throw new AppError(403, 'HOST_ONLY');
}

// The host changes the room settings; only before the game starts. `patch` may hold several keys.
export async function updateSettings(id, userId, patch) {
  const room = await getRoom(id);
  assertHost(room, userId);
  if (room.status !== 'lobby') throw new AppError(409, 'GAME_STARTED');
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new AppError(422, 'INVALID_SETTINGS');
  for (const [key, value] of Object.entries(patch)) {
    if (!isValidOption(SETTINGS_OPTIONS[key], value)) throw new AppError(422, 'INVALID_SETTINGS');
  }
  if (patch.maxPlayers !== undefined && patch.maxPlayers < room.players.length) {
    throw new AppError(409, 'MAX_PLAYERS_TOO_LOW');
  }
  room.settings = { ...room.settings, ...patch };
  await repo.save(room);
  return room;
}

// Takes a player out of a room that has not started yet. If the host goes, the next player
// becomes the host. -> { room, removed } (removed is null when there was nothing to do)
export async function removePlayer(id, userId, { ban = false } = {}) {
  const room = await getRoom(id);
  const removed = room.players.find((p) => p.id === userId) ?? null;
  if (!removed || room.status !== 'lobby') return { room, removed: null };
  room.players = room.players.filter((p) => p.id !== userId);
  if (ban) room.banned.push(userId);
  if (room.hostId === userId && room.players.length > 0) room.hostId = room.players[0].id;
  await repo.save(room);
  return { room, removed };
}

export const leaveRoom = (id, userId) => removePlayer(id, userId);

export async function kickPlayer(id, hostId, targetId) {
  const room = await getRoom(id);
  assertHost(room, hostId);
  if (room.status !== 'lobby') throw new AppError(409, 'GAME_STARTED');
  if (targetId === hostId) throw new AppError(422, 'CANNOT_KICK_SELF');
  if (!room.players.some((p) => p.id === targetId)) throw new AppError(404, 'NOT_IN_ROOM');
  return removePlayer(id, targetId, { ban: true });
}

export async function markStarted(id) {
  const room = await getRoom(id);
  room.status = 'playing';
  await repo.save(room);
}
