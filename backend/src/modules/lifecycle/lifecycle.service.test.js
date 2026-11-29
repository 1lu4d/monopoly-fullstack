import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ACTIONS } from '@monopoly/shared'

const db = vi.hoisted(() => ({ rooms: new Map(), games: new Map() }))
vi.mock('../rooms/rooms.repository.js', () => ({
  save: async (room) => { db.rooms.set(room.id, structuredClone(room)) },
  find: async (id) => structuredClone(db.rooms.get(id) ?? null)
}))
vi.mock('../game/game.repository.js', () => ({
  save: async (id, state) => { db.games.set(id, structuredClone(state)) },
  load: async (id) => structuredClone(db.games.get(id) ?? null)
}))

const rooms = await import('../rooms/rooms.service.js')
const game = await import('../game/game.service.js')
const lifecycle = await import('./lifecycle.service.js')

const user = (id) => ({ sub: id, name: id })
const failsWith = (promise, code) => expect(promise).rejects.toMatchObject({ code })

// a started game: host h + p1 + p2, maxPlayers 4
async function running(settings = { maxPlayers: 4, startingCash: 2000 }) {
  const room = await rooms.createRoom(user('h'))
  await rooms.updateSettings(room.id, 'h', settings)
  await rooms.joinRoom(room.id, user('p1'))
  await rooms.joinRoom(room.id, user('p2'))
  await lifecycle.startGame(room.id, () => game.dispatch(room.id, 'h', { type: ACTIONS.START }))
  return room.id
}
beforeEach(() => { db.rooms.clear(); db.games.clear() })

describe('starting', () => {
  it('uses the room settings and marks the room as playing', async () => {
    const id = await running()
    expect((await rooms.getRoom(id)).status).toBe('playing')
    expect(db.games.get(id).players.h.cash).toBe(2000)
  })
  it('nobody can sit down while the game is being created', async () => {
    const room = await rooms.createRoom(user('h'))
    await rooms.joinRoom(room.id, user('p1'))
    const [, late] = await Promise.all([
      lifecycle.startGame(room.id, () => game.dispatch(room.id, 'h', { type: ACTIONS.START })),
      rooms.enterRoom(room.id, user('late'))
    ])
    // either they got in before the start (and are in the game) or they are only a spectator
    const state = db.games.get(room.id)
    expect(Object.keys(state.players).includes('late')).toBe(late.seated)
  })
})

describe('taking a seat', () => {
  it('in the lobby the spectator just sits down', async () => {
    const room = await rooms.createRoom(user('h'))
    await rooms.joinRoom(room.id, user('p1'))
    await rooms.updateSettings(room.id, 'h', { maxPlayers: 2 })
    expect((await rooms.enterRoom(room.id, user('w'))).seated).toBe(false) // full: spectator
    await rooms.leaveRoom(room.id, 'p1') // a seat frees up
    const result = await lifecycle.takeSeat(room.id, user('w'))
    expect(result).toMatchObject({ added: true, game: null })
    expect(result.room.players.map((p) => p.id)).toEqual(['h', 'w'])
  })
  it('in a running game the newcomer also joins the game with the starting cash', async () => {
    const id = await running()
    const result = await lifecycle.takeSeat(id, user('w'))
    expect(result.added).toBe(true)
    expect(result.game.events).toEqual([{ type: 'PLAYER_JOINED', playerId: 'w' }])
    expect(db.games.get(id).players.w).toMatchObject({ cash: 2000, pos: 0, bankrupt: false })
    expect(db.games.get(id).order.at(-1)).toBe('w')
    expect((await rooms.getRoom(id)).players.map((p) => p.id)).toEqual(['h', 'p1', 'p2', 'w'])
  })
  it('only while there is a seat (maxPlayers is the number of people playing at once)', async () => {
    const id = await running({ maxPlayers: 3, startingCash: 1500 })
    await failsWith(lifecycle.takeSeat(id, user('w')), 'ROOM_FULL')
    await lifecycle.removeFromRunningGame(id, 'p2') // a seat is free again
    await expect(lifecycle.takeSeat(id, user('w'))).resolves.toMatchObject({ added: true })
  })
  it('two spectators racing for the last seat: one wins, the other is told the room is full', async () => {
    const id = await running({ maxPlayers: 4, startingCash: 1500 })
    const results = await Promise.allSettled([lifecycle.takeSeat(id, user('x')), lifecycle.takeSeat(id, user('y'))])
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected'])
    expect((await rooms.getRoom(id)).players).toHaveLength(4)
    expect(Object.keys(db.games.get(id).players)).toHaveLength(4)
  })
  it('someone who played and left can never take a seat again', async () => {
    const id = await running()
    await lifecycle.removeFromRunningGame(id, 'p1')
    await failsWith(lifecycle.takeSeat(id, user('p1')), 'ELIMINATED')
  })
  it('a kicked player cannot', async () => {
    const room = await rooms.createRoom(user('h'))
    await rooms.joinRoom(room.id, user('p1'))
    await rooms.kickPlayer(room.id, 'h', 'p1')
    await failsWith(lifecycle.takeSeat(room.id, user('p1')), 'KICKED')
  })
  it('a seated player asking again changes nothing', async () => {
    const id = await running()
    expect(await lifecycle.takeSeat(id, user('p1'))).toMatchObject({ added: false })
  })
  it('not into a finished game', async () => {
    const id = await running({ maxPlayers: 4, startingCash: 1500 })
    await lifecycle.removeFromRunningGame(id, 'p1')
    await lifecycle.removeFromRunningGame(id, 'p2') // only the host is left: game over
    expect(db.games.get(id).phase).toBe('GAME_OVER')
    await failsWith(lifecycle.takeSeat(id, user('w')), 'GAME_OVER')
  })
})

describe('removing a disconnected player from a running game', () => {
  it('takes them out of the game and the room, frees the seat, and says what happened', async () => {
    const id = await running()
    db.games.get(id).owners[1] = 'p1'
    const result = await lifecycle.removeFromRunningGame(id, 'p1')
    expect(result.game.events[0]).toEqual({ type: 'PLAYER_LEFT', playerId: 'p1' })
    expect(db.games.get(id).players.p1).toMatchObject({ bankrupt: true, left: true, cash: 0 })
    expect(db.games.get(id).owners[1]).toBeUndefined()
    expect(result.room.players.map((p) => p.id)).toEqual(['h', 'p2'])
    expect(result.room.eliminated).toEqual(['p1'])
  })
  it('does nothing for a lobby, for spectators and for players already removed', async () => {
    const room = await rooms.createRoom(user('h'))
    expect(await lifecycle.removeFromRunningGame(room.id, 'h')).toBeNull() // not running
    const id = await running()
    expect(await lifecycle.removeFromRunningGame(id, 'spectator')).toBeNull()
    await lifecycle.removeFromRunningGame(id, 'p1')
    expect(await lifecycle.removeFromRunningGame(id, 'p1')).toBeNull()
  })
  it('a host who is removed hands the host role on', async () => {
    const id = await running()
    const result = await lifecycle.removeFromRunningGame(id, 'h')
    expect(result.room.hostId).toBe('p1')
  })
})

describe('bankruptcy frees the seat too', () => {
  it('the room marks the bankrupt player as eliminated', async () => {
    const id = await running()
    const room = await lifecycle.eliminate(id, 'p1')
    expect(room.players.map((p) => p.id)).toEqual(['h', 'p2'])
    expect(room.eliminated).toEqual(['p1'])
  })
})
