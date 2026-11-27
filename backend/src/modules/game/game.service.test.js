import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ACTIONS } from '@monopoly/shared'

const store = vi.hoisted(() => new Map())
vi.mock('./game.repository.js', () => ({
  load: async (id) => structuredClone(store.get(id) ?? null),
  save: async (id, state) => { store.set(id, structuredClone(state)) }
}))
vi.mock('../rooms/rooms.service.js', () => ({ getRoom: vi.fn(), markStarted: vi.fn() }))

const { createGame } = await import('./engine/index.js')
const service = await import('./game.service.js')

const players = [
  { id: 'a', name: 'A', color: 'red' },
  { id: 'b', name: 'B', color: 'blue' },
  { id: 'c', name: 'C', color: 'green' }
]
const dispatch = (userId, type, payload) => service.dispatch('room1', userId, { type, payload })
const bid = (userId, raise) => dispatch(userId, ACTIONS.AUCTION_BID, { raise })
const pushed = []

// a stands on unowned tile 6 and starts a 5-second realtime auction
async function startAuction() {
  const g = createGame(players, Math.random, { auctionSeconds: 5 })
  g.players.a.pos = 6
  g.phase = 'ACTION'
  store.set('room1', g)
  await dispatch('a', ACTIONS.START_AUCTION)
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-11-27T12:00:00Z'))
  store.clear()
  pushed.length = 0
  service.setNotifier((roomId, state, events) => pushed.push({ roomId, state, events }))
})
afterEach(() => vi.useRealTimers())

describe('realtime auction clock', () => {
  it('the server settles the auction by itself when the countdown runs out', async () => {
    await startAuction()
    await bid('b', 50)
    await vi.advanceTimersByTimeAsync(4_900)
    expect(store.get('room1').phase).toBe('AUCTION')
    await vi.advanceTimersByTimeAsync(200)

    const state = store.get('room1')
    expect(state.phase).toBe('ACTION')
    expect(state.owners[6]).toBe('b')
    expect(pushed).toHaveLength(1)
    expect(pushed[0].events).toEqual([{ type: 'AUCTION_WON', playerId: 'b', tileId: 6, price: 55 }]) // 5 opening + 50
  })

  it('every bid restarts the countdown', async () => {
    await startAuction()
    await vi.advanceTimersByTimeAsync(4_000)
    await bid('b', 5)
    await vi.advanceTimersByTimeAsync(4_000) // 8s after the start, but only 4s after the bid
    expect(store.get('room1').phase).toBe('AUCTION')
    await vi.advanceTimersByTimeAsync(1_100)
    expect(store.get('room1').phase).toBe('ACTION')
  })

  it('nobody outbids the starter: they get the property for the opening $5', async () => {
    await startAuction()
    await vi.advanceTimersByTimeAsync(5_100)
    expect(store.get('room1').owners[6]).toBe('a')
    expect(pushed[0].events[0]).toEqual({ type: 'AUCTION_WON', playerId: 'a', tileId: 6, price: 5 })
  })

  it('a late action settles the auction first, then fails (timer lost, e.g. after a restart)', async () => {
    await startAuction()
    await bid('b', 5)
    // the clock jumps forward without the timer firing = a timer that was lost (e.g. server restart)
    vi.setSystemTime(new Date(Date.now() + 6_000))
    await expect(bid('c', 5)).rejects.toMatchObject({ status: 422 })
    expect(store.get('room1').owners[6]).toBe('b')
    expect(pushed).toHaveLength(1)
  })

  it('serving the state to a (re)connecting player settles an overdue auction', async () => {
    await startAuction()
    await bid('b', 5)
    vi.setSystemTime(new Date(Date.now() + 6_000))
    const publicState = await service.getPublicState('room1', 'a')
    expect(publicState.phase).toBe('ACTION')
    expect(publicState.auction).toBeNull()
    expect(pushed).toHaveLength(1)
  })
})

describe('one action at a time per room', () => {
  it('simultaneous bids are all applied (no lost update)', async () => {
    await startAuction()
    await Promise.all([bid('b', 5), bid('c', 50), bid('a', 100)])
    const { auction } = store.get('room1')
    expect(auction.bid).toBe(160) // 5 opening + 5 + 50 + 100
    expect(auction.bidderId).toBe('a')
  })

  it('a failing action does not block the next one', async () => {
    await startAuction()
    await expect(bid('b', 7)).rejects.toMatchObject({ status: 422 })
    await expect(bid('b', 5)).resolves.toBeDefined()
    expect(store.get('room1').auction.bid).toBe(10)
  })
})
