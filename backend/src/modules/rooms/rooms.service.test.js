import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '@monopoly/shared'

const store = vi.hoisted(() => new Map())
vi.mock('./rooms.repository.js', () => ({
  save: async (room) => { store.set(room.id, structuredClone(room)) },
  find: async (id) => structuredClone(store.get(id) ?? null)
}))

const service = await import('./rooms.service.js')

const user = (id, name = id) => ({ sub: id, name })
const failsWith = (promise, code) => expect(promise).rejects.toMatchObject({ code })

// a lobby with host h and players p1, p2
async function lobby() {
  const room = await service.createRoom(user('h'))
  await service.joinRoom(room.id, user('p1'))
  await service.joinRoom(room.id, user('p2'))
  return room.id
}

beforeEach(() => store.clear())

describe('creating and joining', () => {
  it('a new room has the default settings and its creator as host and first player', async () => {
    const room = await service.createRoom(user('h', 'Host'))
    expect(room).toMatchObject({ hostId: 'h', status: 'lobby', settings: DEFAULT_SETTINGS, banned: [] })
    expect(room.players).toEqual([{ id: 'h', name: 'Host', color: 'red' }])
  })
  it('rejoining does not add the player again and says so', async () => {
    const { id } = await service.createRoom(user('h'))
    const again = await service.enterRoom(id, user('h'))
    expect(again.added).toBe(false)
    expect(again.room.players).toHaveLength(1)
    expect((await service.enterRoom(id, user('p1'))).added).toBe(true)
  })
  it('with the room full a newcomer is only a spectator (no seat, no error)', async () => {
    const { id } = await service.createRoom(user('h'))
    await service.updateSettings(id, 'h', { maxPlayers: 2 })
    await service.joinRoom(id, user('p1'))
    const result = await service.enterRoom(id, user('p2'))
    expect(result).toMatchObject({ seated: false, added: false })
    expect(result.room.players.map((p) => p.id)).toEqual(['h', 'p1'])
  })
  it('a free seat in the lobby is taken at once', async () => {
    const { id } = await service.createRoom(user('h'))
    expect(await service.enterRoom(id, user('p1'))).toMatchObject({ seated: true, added: true })
    expect(await service.enterRoom(id, user('p1'))).toMatchObject({ seated: true, added: false })
  })
  it('two people racing for the last seat: only one gets it', async () => {
    const { id } = await service.createRoom(user('h'))
    await service.updateSettings(id, 'h', { maxPlayers: 2 })
    const [a, b] = await Promise.all([service.enterRoom(id, user('x')), service.enterRoom(id, user('y'))])
    expect([a.seated, b.seated].sort()).toEqual([false, true])
    expect((await service.getRoom(id)).players).toHaveLength(2)
  })
  it('a kicked user cannot even watch', async () => {
    const id = await lobby()
    await service.kickPlayer(id, 'h', 'p1')
    await failsWith(service.enterRoom(id, user('p1')), 'KICKED')
  })
  it('a freed colour is given to the next player', async () => {
    const id = await lobby()
    await service.removePlayer(id, 'p1')
    const room = await service.joinRoom(id, user('p3'))
    expect(room.players.map((p) => p.color).sort()).toEqual(['blue', 'green', 'red'].sort())
    expect(new Set(room.players.map((p) => p.color)).size).toBe(3)
  })
  it('in a running game a newcomer watches first, even with free seats', async () => {
    const id = await lobby()
    await service.markStarted(id)
    expect(await service.enterRoom(id, user('late'))).toMatchObject({ seated: false, added: false })
    expect((await service.getRoom(id)).players).toHaveLength(3)
    expect(await service.enterRoom(id, user('p1'))).toMatchObject({ seated: true, added: false }) // players come back
  })
  it('rooms saved before settings existed get the defaults', async () => {
    store.set('old', { id: 'old', hostId: 'h', status: 'lobby', players: [{ id: 'h', name: 'h', color: 'red' }] })
    const room = await service.getRoom('old')
    expect(room.settings).toEqual(DEFAULT_SETTINGS)
    expect(room.banned).toEqual([])
  })
})

describe('room settings', () => {
  it('only the host can change them', async () => {
    const id = await lobby()
    await failsWith(service.updateSettings(id, 'p1', { trading: false }), 'HOST_ONLY')
  })
  it('a change is saved, partial patches keep the other settings', async () => {
    const id = await lobby()
    const room = await service.updateSettings(id, 'h', { auction: 'turns', startingCash: 2500 })
    expect(room.settings).toEqual({ ...DEFAULT_SETTINGS, auction: 'turns', startingCash: 2500 })
    expect((await service.getRoom(id)).settings.auction).toBe('turns')
    const second = await service.updateSettings(id, 'h', { trading: false })
    expect(second.settings).toMatchObject({ auction: 'turns', startingCash: 2500, trading: false })
  })
  it('rejects unknown settings and invalid values', async () => {
    const id = await lobby()
    for (const patch of [{ nope: 1 }, { auction: 'dutch' }, { auctionSeconds: 7 }, { startingCash: 499 }, { startingCash: 10001 }, { startingCash: 1500.5 }, { startingCash: '2000' }, { trading: 'yes' }, { auctionMandatory: 'yes' }, { liquidation: 'mortgage' }, null, [], 'x']) {
      await failsWith(service.updateSettings(id, 'h', patch), 'INVALID_SETTINGS')
    }
  })
  it('accepts any integer inside a range, not only the slider steps', async () => {
    const id = await lobby()
    expect((await service.updateSettings(id, 'h', { startingCash: 2750 })).settings.startingCash).toBe(2750)
  })
  it('maxPlayers cannot go below the number of players already inside', async () => {
    const id = await lobby() // 3 players
    await failsWith(service.updateSettings(id, 'h', { maxPlayers: 2 }), 'MAX_PLAYERS_TOO_LOW')
    expect((await service.updateSettings(id, 'h', { maxPlayers: 3 })).settings.maxPlayers).toBe(3)
  })
  it('cannot be changed after the game started', async () => {
    const id = await lobby()
    await service.markStarted(id)
    await failsWith(service.updateSettings(id, 'h', { trading: false }), 'GAME_STARTED')
  })
  it('an invalid patch changes nothing (even its valid keys)', async () => {
    const id = await lobby()
    await failsWith(service.updateSettings(id, 'h', { trading: false, auction: 'dutch' }), 'INVALID_SETTINGS')
    expect((await service.getRoom(id)).settings.trading).toBe(true)
  })
})

describe('leaving and the host role', () => {
  it('a leaving player is removed from the lobby', async () => {
    const id = await lobby()
    const { room, removed } = await service.leaveRoom(id, 'p1')
    expect(removed.id).toBe('p1')
    expect(room.players.map((p) => p.id)).toEqual(['h', 'p2'])
  })
  it('when the host leaves, the next player becomes the host', async () => {
    const id = await lobby()
    const { room } = await service.leaveRoom(id, 'h')
    expect(room.hostId).toBe('p1')
    expect(room.players.map((p) => p.id)).toEqual(['p1', 'p2'])
    await expect(service.updateSettings(id, 'p1', { trading: false })).resolves.toBeDefined()
  })
  it('someone who is not in the room, or a running game, is left alone', async () => {
    const id = await lobby()
    expect((await service.leaveRoom(id, 'stranger')).removed).toBeNull()
    await service.markStarted(id)
    const result = await service.leaveRoom(id, 'p1')
    expect(result.removed).toBeNull()
    expect(result.room.players).toHaveLength(3)
  })
})

describe('kicking', () => {
  it('only the host can kick', async () => {
    const id = await lobby()
    await failsWith(service.kickPlayer(id, 'p1', 'p2'), 'HOST_ONLY')
  })
  it('removes the player and bans them from coming back', async () => {
    const id = await lobby()
    const { room, removed } = await service.kickPlayer(id, 'h', 'p1')
    expect(removed.id).toBe('p1')
    expect(room.players.map((p) => p.id)).toEqual(['h', 'p2'])
    await failsWith(service.joinRoom(id, user('p1')), 'KICKED')
  })
  it('the host cannot kick themselves, nor someone who is not there, nor in a running game', async () => {
    const id = await lobby()
    await failsWith(service.kickPlayer(id, 'h', 'h'), 'CANNOT_KICK_SELF')
    await failsWith(service.kickPlayer(id, 'h', 'stranger'), 'NOT_IN_ROOM')
    await service.markStarted(id)
    await failsWith(service.kickPlayer(id, 'h', 'p1'), 'GAME_STARTED')
  })
})

describe('seats and spectators', () => {
  it('seatsFree follows the maxPlayers setting and the people sitting', async () => {
    const id = await lobby()
    expect(service.seatsFree(await service.getRoom(id))).toBe(true)
    await service.updateSettings(id, 'h', { maxPlayers: 3 })
    expect(service.seatsFree(await service.getRoom(id))).toBe(false)
  })
  it('eliminating a player frees the seat and marks them (they can only watch)', async () => {
    const id = await lobby()
    const room = await service.eliminateNow(id, 'p1')
    expect(room.players.map((p) => p.id)).toEqual(['h', 'p2'])
    expect(room.eliminated).toEqual(['p1'])
    expect(service.seatsFree(room)).toBe(true)
  })
  it('an eliminated player who comes back is a spectator, even in the lobby with free seats', async () => {
    const id = await lobby()
    await service.eliminateNow(id, 'p1')
    expect(await service.enterRoom(id, user('p1'))).toMatchObject({ seated: false })
    await expect(service.seatNow(id, user('p1'))).rejects.toMatchObject({ code: 'ELIMINATED' })
  })
  it('eliminating the host passes the host role on', async () => {
    const id = await lobby()
    const room = await service.eliminateNow(id, 'h')
    expect(room.hostId).toBe('p1')
  })
  it('eliminating someone who does not sit there changes nothing', async () => {
    const id = await lobby()
    const room = await service.eliminateNow(id, 'stranger')
    expect(room.eliminated).toEqual([])
  })
  it('a full table refuses a seat; the error is ROOM_FULL', async () => {
    const id = await lobby()
    await service.updateSettings(id, 'h', { maxPlayers: 3 })
    await expect(service.seatNow(id, user('late'))).rejects.toMatchObject({ code: 'ROOM_FULL' })
  })
  it('a new seat gets a free colour', async () => {
    const id = await lobby()
    await service.eliminateNow(id, 'p1') // blue is free again
    const room = await service.seatNow(id, user('n'))
    expect(room.players.find((p) => p.id === 'n').color).toBe('blue')
  })
})
