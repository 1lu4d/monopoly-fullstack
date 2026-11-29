import { randomBytes } from 'node:crypto';
import { DEFAULT_SETTINGS, SETTINGS_OPTIONS, isValidOption } from '@monopoly/shared';
import { AppError } from '../../common/errors.js';
import { createKeyedLock } from '../../common/lock.js';
import * as repo from './rooms.repository.js';

const COLORS = ['red', 'blue', 'green', 'yellow', 'purple', 'orange'];

// room = { id, hostId, status: 'lobby' | 'playing',
//          players: [{ id, name, color }]   <- the people who SIT at the table right now
//          eliminated: [userId]             <- left / went bankrupt: they can only watch from now on
//          settings: { ...rules, maxPlayers }, banned: [userId] }
// Everybody else who is connected to the room is a spectator (not stored: it only lives in sockets).
// Rooms saved before settings / eliminated existed get defaults when they are read.
const withDefaults = (room) => ({
  ...room,
  settings: { ...DEFAULT_SETTINGS, ...room.settings },
  banned: room.banned ?? [],
  eliminated: room.eliminated ?? [],
});

// One change of a room at a time. Code that must hold the lock around SEVERAL steps (see
// lifecycle.service.js) uses withLock together with the *Now functions below.
const locks = createKeyedLock();
export const withLock = (id, task) => locks.run(id, task);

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
    eliminated: [],
  };
  await repo.save(room);
  return joinRoom(room.id, user);
}

export const seatsFree = (room) => room.players.length < room.settings.maxPlayers;
export const isSeated = (room, userId) => room.players.some((p) => p.id === userId);
const pickColor = (room) => COLORS.find((c) => !room.players.some((p) => p.color === c)) ?? COLORS[0];

// Who may sit down: not kicked, not someone who already played (and left / went bankrupt),
// and there must be a free seat.
export function assertCanSeat(room, userId) {
  if (room.banned.includes(userId)) throw new AppError(403, 'KICKED');
  if (room.eliminated.includes(userId)) throw new AppError(403, 'ELIMINATED');
  if (!seatsFree(room)) throw new AppError(409, 'ROOM_FULL');
}

export const makeSeat = (room, user) => ({ id: user.sub, name: user.name, color: pickColor(room) });

// call inside withLock
export async function seatNow(id, user) {
  const room = await getRoom(id);
  assertCanSeat(room, user.sub);
  room.players.push(makeSeat(room, user));
  await repo.save(room);
  return room;
}

// Entering a room. -> { room, seated, added }
//  seated: the user has a seat (new or old); added: they just sat down.
//  Before the game starts a free seat is taken at once. Otherwise (room full, game running,
//  or the user already played) they come in as a spectator; a seat in a running game must be
//  asked for (lifecycle.takeSeat).
export function enterRoom(id, user) {
  return withLock(id, async () => {
    const room = await getRoom(id);
    if (isSeated(room, user.sub)) return { room, seated: true, added: false }; // back after a reconnect
    if (room.banned.includes(user.sub)) throw new AppError(403, 'KICKED');
    if (room.status === 'lobby' && !room.eliminated.includes(user.sub) && seatsFree(room)) {
      return { room: await seatNow(id, user), seated: true, added: true };
    }
    return { room, seated: false, added: false };
  });
}

export const joinRoom = async (id, user) => (await enterRoom(id, user)).room;

function assertHost(room, userId) {
  if (room.hostId !== userId) throw new AppError(403, 'HOST_ONLY');
}

// The host changes the room settings; only before the game starts. `patch` may hold several keys.
export function updateSettings(id, userId, patch) {
  return withLock(id, async () => {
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
  });
}

// Takes a player out of a room that has not started yet. If the host goes, the next player
// becomes the host. -> { room, removed } (removed is null when there was nothing to do)
async function removePlayerNow(id, userId, { ban = false } = {}) {
  const room = await getRoom(id);
  const removed = room.players.find((p) => p.id === userId) ?? null;
  if (!removed || room.status !== 'lobby') return { room, removed: null };
  room.players = room.players.filter((p) => p.id !== userId);
  if (ban) room.banned.push(userId);
  if (room.hostId === userId && room.players.length > 0) room.hostId = room.players[0].id;
  await repo.save(room);
  return { room, removed };
}

export const removePlayer = (id, userId, options) => withLock(id, () => removePlayerNow(id, userId, options));
export const leaveRoom = (id, userId) => removePlayer(id, userId);

export function kickPlayer(id, hostId, targetId) {
  return withLock(id, async () => {
    const room = await getRoom(id);
    assertHost(room, hostId);
    if (room.status !== 'lobby') throw new AppError(409, 'GAME_STARTED');
    if (targetId === hostId) throw new AppError(422, 'CANNOT_KICK_SELF');
    if (!room.players.some((p) => p.id === targetId)) throw new AppError(404, 'NOT_IN_ROOM');
    return removePlayerNow(id, targetId, { ban: true });
  });
}

// A player of a RUNNING game is out (left / went bankrupt): the seat is freed, they can only
// watch from now on. The host role moves on like in the lobby. Call inside withLock.
export async function eliminateNow(id, userId) {
  const room = await getRoom(id);
  if (!room.players.some((p) => p.id === userId)) return room;
  room.players = room.players.filter((p) => p.id !== userId);
  room.eliminated = [...new Set([...room.eliminated, userId])];
  if (room.hostId === userId && room.players.length > 0) room.hostId = room.players[0].id;
  await repo.save(room);
  return room;
}

// call inside withLock (game.start does)
export async function markStartedNow(id) {
  const room = await getRoom(id);
  room.status = 'playing';
  await repo.save(room);
}
export const markStarted = (id) => withLock(id, () => markStartedNow(id));
