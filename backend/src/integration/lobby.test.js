// Real socket.io server + real handlers; only the storage (Redis / Postgres repositories) is replaced
// by in-memory versions. Covers the whole room flow: join, settings, chat, kick, leave, presence, start.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import { io as connect } from 'socket.io-client'
import { C2S, S2C, ACTIONS } from '@monopoly/shared'

const db = vi.hoisted(() => ({ rooms: new Map(), chat: new Map(), games: new Map() }))
vi.mock('../modules/rooms/rooms.repository.js', () => ({
  save: async (room) => { db.rooms.set(room.id, structuredClone(room)) },
  find: async (id) => structuredClone(db.rooms.get(id) ?? null)
}))
vi.mock('../modules/chat/chat.repository.js', () => ({
  append: async (roomId, message) => { db.chat.set(roomId, [...(db.chat.get(roomId) ?? []), message].slice(-100)) },
  history: async (roomId) => structuredClone(db.chat.get(roomId) ?? [])
}))
vi.mock('../modules/game/game.repository.js', () => ({
  save: async (id, state) => { db.games.set(id, structuredClone(state)) },
  load: async (id) => structuredClone(db.games.get(id) ?? null)
}))

const rooms = await import('../modules/rooms/rooms.service.js')
const { registerRoomHandlers, initRoomPresence } = await import('../modules/rooms/rooms.handlers.js')
const { registerChatHandlers } = await import('../modules/chat/chat.handlers.js')
const { registerGameHandlers, initGameBroadcast } = await import('../modules/game/game.handlers.js')

let httpServer
let io
let url
const clients = []

beforeAll(async () => {
  httpServer = createServer()
  io = new Server(httpServer)
  io.use((socket, next) => { // stands in for the JWT middleware
    const { userId, name } = socket.handshake.auth
    socket.data.user = { sub: userId, name: name ?? userId }
    next()
  })
  initGameBroadcast(io)
  initRoomPresence(io, { graceMs: 150 })
  io.on('connection', (socket) => {
    registerRoomHandlers(io, socket)
    registerChatHandlers(io, socket)
    registerGameHandlers(io, socket)
  })
  await new Promise((resolve) => httpServer.listen(0, resolve))
  url = `http://localhost:${httpServer.address().port}`
})
afterAll(async () => { io.close(); await new Promise((resolve) => httpServer.close(resolve)) })
beforeEach(() => { db.rooms.clear(); db.chat.clear(); db.games.clear() })
afterEach(() => { while (clients.length) clients.pop().disconnect() })

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// a client that records everything the server pushes
function client(userId) {
  const socket = connect(url, { auth: { userId, name: userId }, forceNew: true, reconnection: false })
  const seen = { room: [], chat: [], history: [], kicked: 0, game: [] }
  socket.on(S2C.ROOM_STATE, (room) => seen.room.push(room))
  socket.on(S2C.CHAT_MESSAGE, (message) => seen.chat.push(message))
  socket.on(S2C.CHAT_HISTORY, (messages) => seen.history.push(messages))
  socket.on(S2C.ROOM_KICKED, () => { seen.kicked += 1 })
  socket.on(S2C.GAME_STATE, (state) => seen.game.push(state))
  const call = (event, payload) => new Promise((resolve) => socket.emit(event, payload, resolve))
  const api = {
    socket, seen, call,
    join: (roomId) => call(C2S.ROOM_JOIN, { roomId }),
    settings: (patch) => call(C2S.ROOM_SETTINGS, patch),
    kick: (userId) => call(C2S.ROOM_KICK, { userId }),
    leave: () => call(C2S.ROOM_LEAVE),
    say: (text) => call(C2S.CHAT_SEND, { text }),
    act: (type, payload) => call(C2S.GAME_ACTION, { type, payload }),
    lastRoom: () => seen.room.at(-1),
    keys: () => seen.chat.filter((m) => m.kind === 'system').map((m) => `${m.key}:${m.params.name ?? ''}`)
  }
  clients.push(socket)
  return new Promise((resolve) => socket.on('connect', () => resolve(api)))
}

async function lobby(names = ['h', 'g1']) {
  const room = await rooms.createRoom({ sub: 'h', name: 'h' })
  const people = []
  for (const name of names) {
    const c = await client(name)
    expect((await c.join(room.id)).ok).toBe(true)
    people.push(c)
  }
  await sleep(30)
  return { roomId: room.id, people }
}

describe('joining', () => {
  it('the ack carries the room (with its settings) and the chat history follows', async () => {
    const room = await rooms.createRoom({ sub: 'h', name: 'h' })
    const host = await client('h')
    const ack = await host.join(room.id)
    expect(ack.ok).toBe(true)
    expect(ack.result.settings.maxPlayers).toBe(6)
    await sleep(30)
    expect(host.seen.history).toHaveLength(1)
    expect(host.lastRoom().players).toHaveLength(1)
  })
  it('a new player is announced in the chat to everybody, a rejoin is not', async () => {
    const { roomId, people: [host, guest] } = await lobby()
    expect(host.keys()).toEqual(['player_joined:g1'])
    expect(guest.keys()).toEqual(['player_joined:g1']) // joins see their own announcement live
    await guest.join(roomId) // same player again
    await sleep(30)
    expect(host.keys()).toEqual(['player_joined:g1'])
  })
  it('a late joiner receives the earlier messages as history', async () => {
    const { roomId, people: [host] } = await lobby(['h'])
    await host.say('hello')
    const late = await client('g2')
    await late.join(roomId)
    await sleep(30)
    // the host was put into the room when it was created (no announcement), then they said hello
    expect(late.seen.history[0].map((m) => m.text ?? m.key)).toEqual(['hello'])
  })
  it('a full room refuses, the limit follows the maxPlayers setting', async () => {
    const { roomId, people: [host] } = await lobby(['h'])
    expect((await host.settings({ maxPlayers: 2 })).ok).toBe(true)
    const one = await client('g1'); expect((await one.join(roomId)).ok).toBe(true)
    const two = await client('g2'); expect(await two.join(roomId)).toMatchObject({ ok: false, code: 'ROOM_FULL' })
  })
})

describe('settings', () => {
  it('the host changes them and everybody sees the change at once', async () => {
    const { people: [host, guest] } = await lobby()
    const ack = await host.settings({ auction: 'turns', startingCash: 2750 })
    expect(ack.ok).toBe(true)
    await sleep(30)
    for (const player of [host, guest]) expect(player.lastRoom().settings).toMatchObject({ auction: 'turns', startingCash: 2750, trading: true })
  })
  it('a guest cannot, and invalid values are refused', async () => {
    const { people: [host, guest] } = await lobby()
    expect(await guest.settings({ trading: false })).toMatchObject({ ok: false, code: 'HOST_ONLY' })
    expect(await host.settings({ startingCash: 1 })).toMatchObject({ ok: false, code: 'INVALID_SETTINGS' })
    expect(await host.settings({ nope: true })).toMatchObject({ ok: false, code: 'INVALID_SETTINGS' })
    expect(host.lastRoom().settings.trading).toBe(true)
  })
  it('there is no settings-change message in the chat (only joins / leaves / start)', async () => {
    const { people: [host] } = await lobby()
    await host.settings({ trading: false })
    await sleep(30)
    expect(host.keys()).toEqual(['player_joined:g1'])
  })
})

describe('chat', () => {
  it('messages reach every player of the room with the sender\'s name and colour', async () => {
    const { people: [host, guest] } = await lobby()
    expect((await guest.say('  привет ')).ok).toBe(true)
    await sleep(30)
    for (const player of [host, guest]) {
      const message = player.seen.chat.find((m) => m.kind === 'user')
      expect(message).toMatchObject({ name: 'g1', text: 'привет', color: 'blue' })
    }
  })
  it('refuses empty, long and too-fast messages', async () => {
    const { people: [host] } = await lobby()
    expect(await host.say('   ')).toMatchObject({ ok: false, code: 'CHAT_EMPTY' })
    expect(await host.say('x'.repeat(201))).toMatchObject({ ok: false, code: 'CHAT_TOO_LONG' })
    expect((await host.say('one')).ok).toBe(true)
    expect(await host.say('two')).toMatchObject({ ok: false, code: 'CHAT_RATE_LIMITED' })
  })
  it('someone who has not joined a room cannot chat', async () => {
    await lobby()
    const stranger = await client('nobody')
    expect(await stranger.say('hi')).toMatchObject({ ok: false, code: 'NOT_IN_ROOM' })
  })
  it('messages of one room never reach another room', async () => {
    const first = await lobby(['h'])
    const secondRoom = await rooms.createRoom({ sub: 'x', name: 'x' })
    const other = await client('x'); await other.join(secondRoom.id)
    await sleep(30)
    await first.people[0].say('secret')
    await sleep(30)
    expect(other.seen.chat.some((m) => m.text === 'secret')).toBe(false)
  })
})

describe('kicking and leaving', () => {
  it('the host kicks a player: they are told, the others see the new list and a chat note', async () => {
    const { roomId, people: [host, guest] } = await lobby(['h', 'g1', 'g2'].slice(0, 2))
    const third = await client('g2'); await third.join(roomId); await sleep(30)
    expect((await host.kick('g1')).ok).toBe(true)
    await sleep(50)
    expect(guest.seen.kicked).toBe(1)
    expect(host.lastRoom().players.map((p) => p.id)).toEqual(['h', 'g2'])
    expect(third.keys()).toContain('player_kicked:g1')
    expect(guest.seen.chat.map((m) => m.key)).not.toContain('player_kicked') // the kicked player left the room's channel
  })
  it('a kicked player cannot come back; a guest cannot kick', async () => {
    const { roomId, people: [host, guest] } = await lobby()
    expect(await guest.kick('h')).toMatchObject({ ok: false, code: 'HOST_ONLY' })
    await host.kick('g1')
    const again = await client('g1')
    expect(await again.join(roomId)).toMatchObject({ ok: false, code: 'KICKED' })
  })
  it('leaving removes the player at once; the next player becomes host when the host leaves', async () => {
    const { roomId, people: [host, guest] } = await lobby()
    expect((await host.leave()).ok).toBe(true)
    await sleep(50)
    expect(guest.lastRoom().players.map((p) => p.id)).toEqual(['g1'])
    expect(guest.lastRoom().hostId).toBe('g1')
    expect(guest.keys()).toContain('player_left:h')
    expect((await guest.settings({ trading: false })).ok).toBe(true) // the new host can change settings
    expect((await rooms.getRoom(roomId)).hostId).toBe('g1')
  })
})

describe('presence', () => {
  it('a player whose connection drops is removed from the lobby after the grace period', async () => {
    const { people: [host, guest] } = await lobby()
    guest.socket.disconnect()
    await sleep(60)
    expect(host.lastRoom().players).toHaveLength(2) // not yet
    await sleep(200)
    expect(host.lastRoom().players.map((p) => p.id)).toEqual(['h'])
    expect(host.keys()).toContain('player_left:g1')
  })
  it('a quick reconnect (page refresh) keeps the player and the host role, silently', async () => {
    const { roomId, people: [host] } = await lobby(['h'])
    host.socket.disconnect()
    await sleep(40)
    const back = await client('h')
    expect((await back.join(roomId)).ok).toBe(true)
    await sleep(300)
    const room = await rooms.getRoom(roomId)
    expect(room.players.map((p) => p.id)).toEqual(['h'])
    expect(room.hostId).toBe('h')
    expect(back.keys()).toEqual([])
  })
  it('a second tab keeps the player in the room', async () => {
    const { roomId, people: [host, guest] } = await lobby()
    const tab = await client('g1'); await tab.join(roomId)
    guest.socket.disconnect()
    await sleep(300)
    expect((await rooms.getRoom(roomId)).players.map((p) => p.id)).toEqual(['h', 'g1'])
  })
})

describe('starting the game', () => {
  it('uses the room settings, announces the start and freezes the settings', async () => {
    const { roomId, people: [host, guest] } = await lobby()
    await host.settings({ startingCash: 2000, auction: 'turns', trading: false })
    expect((await host.act(ACTIONS.START)).ok).toBe(true)
    await sleep(60)
    expect(host.seen.game.at(-1).players.h.cash).toBe(2000)
    expect(host.seen.game.at(-1).rules).toMatchObject({ auction: 'turns', trading: false, startingCash: 2000 })
    expect(guest.keys()).toContain('game_started:')
    expect(await host.settings({ trading: true })).toMatchObject({ ok: false, code: 'GAME_STARTED' })
    expect(await host.kick('g1')).toMatchObject({ ok: false, code: 'GAME_STARTED' })
    expect((await rooms.getRoom(roomId)).status).toBe('playing')
  })
  it('only the host can start', async () => {
    const { people: [, guest] } = await lobby()
    expect(await guest.act(ACTIONS.START)).toMatchObject({ ok: false, code: 'HOST_ONLY' })
  })
  it('during the game a lost connection is announced (after the grace period) and the return too', async () => {
    const { roomId, people: [host, guest] } = await lobby()
    await host.act(ACTIONS.START)
    await sleep(40)
    guest.socket.disconnect()
    await sleep(300)
    expect(host.keys()).toContain('player_disconnected:g1')
    const back = await client('g1'); await back.join(roomId)
    await sleep(60)
    expect(host.keys()).toContain('player_reconnected:g1')
    expect((await rooms.getRoom(roomId)).players).toHaveLength(2) // nobody is removed from a running game
  })
})
