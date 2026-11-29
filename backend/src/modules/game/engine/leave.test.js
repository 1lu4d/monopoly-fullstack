import { describe, it, expect } from 'vitest'
import { ACTIONS } from '@monopoly/shared'
import { createGame, applyAction, removePlayerFromGame, addPlayerToGame, settleAuction } from './index.js'
import { toPublicState } from '../game.serializer.js'

const three = [
  { id: 'a', name: 'A', color: 'red' },
  { id: 'b', name: 'B', color: 'blue' },
  { id: 'c', name: 'C', color: 'green' }
]
const two = three.slice(0, 2)
const T0 = 1_000_000
const act = (state, id, type, payload, now = T0) => applyAction(state, id, { type, payload }, undefined, now)
const leave = (state, id) => removePlayerFromGame(state, id, T0)

describe('a player who stayed disconnected is removed from the game', () => {
  it('their money goes to the bank, their properties become free and lose their houses', () => {
    const g = createGame(three)
    Object.assign(g.owners, { 1: 'b', 3: 'b', 8: 'c' })
    g.buildings = { 1: 2, 3: 1 }
    const { state, events } = leave(g, 'b')
    expect(state.players.b).toMatchObject({ cash: 0, bankrupt: true, left: true })
    expect(state.owners).toEqual({ 8: 'c' })
    expect(state.buildings).toEqual({})
    expect(state.players.a.cash).toBe(1500) // nobody inherits anything
    expect(events[0]).toEqual({ type: 'PLAYER_LEFT', playerId: 'b' })
    expect(state.players.b.pos).toBeDefined()
  })
  it('their Get Out of Jail Free cards go back to their decks', () => {
    const g = createGame(three)
    g.players.b.jailCards = 2
    g.players.b.jailCardIds = ['chance.jail_free', 'chest.jail_free']
    g.secret.decks.chance = g.secret.decks.chance.filter((id) => id !== 'chance.jail_free')
    g.secret.decks.chest = g.secret.decks.chest.filter((id) => id !== 'chest.jail_free')
    const { state } = leave(g, 'b')
    expect(state.secret.decks.chance.at(-1)).toBe('chance.jail_free')
    expect(state.secret.decks.chest.at(-1)).toBe('chest.jail_free')
    expect(state.players.b.jailCards).toBe(0)
  })
  it('does nothing for unknown players, those already out, or a finished game', () => {
    const g = createGame(three)
    expect(leave(g, 'zed')).toBeNull()
    const after = leave(g, 'b').state
    expect(leave(after, 'b')).toBeNull()
    g.phase = 'GAME_OVER'
    expect(leave(g, 'a')).toBeNull()
  })
  it('does not change the original state', () => {
    const g = createGame(three)
    leave(g, 'b')
    expect(g.players.b.bankrupt).toBe(false)
  })
  it('the other players keep playing; the leaver is skipped in the turn order', () => {
    const g = createGame(three)
    g.turn = 0 // a's turn
    const { state } = leave(g, 'b')
    expect(state.phase).toBe('ROLL')
    expect(state.order[state.turn]).toBe('a')
    const ended = act({ ...state, phase: 'ACTION' }, 'a', ACTIONS.END_TURN, undefined)
    expect(ended.state.order[ended.state.turn]).toBe('c')
  })
})

describe('it was their turn', () => {
  it('the turn passes to the next player, in a fresh roll phase', () => {
    const g = createGame(three)
    g.phase = 'ACTION'
    g.extraRoll = true
    const { state, events } = leave(g, 'a')
    expect(state.order[state.turn]).toBe('b')
    expect(state.phase).toBe('ROLL')
    expect(state.extraRoll).toBe(false)
    expect(events.map((e) => e.type)).toEqual(['PLAYER_LEFT', 'TURN_ENDED'])
  })
  it('a debt is paid from CASH only, the rest of the cash goes to the bank, then the turn moves on', () => {
    const g = createGame(three)
    g.phase = 'DEBT'
    g.players.a.cash = 80
    g.debt = { playerId: 'a', amount: 300, creditorId: 'b', resume: null }
    g.owners[1] = 'a' // properties are NOT sold to pay: they go to the bank
    const { state } = leave(g, 'a')
    expect(state.players.b.cash).toBe(1580) // got all the cash that was there, not the whole debt
    expect(state.debt).toBeNull()
    expect(state.owners[1]).toBeUndefined()
    expect(state.phase).toBe('ROLL')
    expect(state.order[state.turn]).toBe('b')
  })
  it('a debt smaller than the cash is paid in full and the remainder disappears', () => {
    const g = createGame(three)
    g.phase = 'DEBT'
    g.players.a.cash = 500
    g.debt = { playerId: 'a', amount: 120, creditorId: 'b', resume: null }
    const { state } = leave(g, 'a')
    expect(state.players.b.cash).toBe(1620)
    expect(state.players.c.cash).toBe(1500)
    expect(state.players.a.cash).toBe(0)
  })
  it('a debt to the bank is simply gone', () => {
    const g = createGame(three)
    g.phase = 'DEBT'
    g.players.a.cash = 50
    g.debt = { playerId: 'a', amount: 200, creditorId: null, resume: null }
    const { state } = leave(g, 'a')
    expect(state.players.b.cash).toBe(1500)
    expect(state.debt).toBeNull()
  })
  it('a debt to several players is paid in order as far as the cash goes', () => {
    const g = createGame(three)
    g.phase = 'DEBT'
    g.players.a.cash = 70
    g.debt = { playerId: 'a', amount: 100, creditorId: null, resume: null, payouts: [{ to: 'b', amount: 50 }, { to: 'c', amount: 50 }] }
    const { state } = leave(g, 'a')
    expect(state.players.b.cash).toBe(1550)
    expect(state.players.c.cash).toBe(1520)
  })
})

describe('game over', () => {
  it('when one player is left they win', () => {
    const { state, events } = leave(createGame(two), 'a')
    expect(state.phase).toBe('GAME_OVER')
    expect(state.winnerId).toBe('b')
    expect(events.map((e) => e.type)).toEqual(['PLAYER_LEFT', 'GAME_OVER'])
  })
})

describe('auctions and trades', () => {
  const standing = (rules) => {
    const g = createGame(three, Math.random, rules)
    g.players.a.pos = 6
    g.phase = 'ACTION'
    return act(g, 'a', ACTIONS.START_AUCTION).state
  }
  it('the player who started the auction leaves: the auction is cancelled and the turn passes', () => {
    const { state, events } = leave(standing(), 'a')
    expect(state.auction).toBeNull()
    expect(state.owners[6]).toBeUndefined()
    expect(events.map((e) => e.type)).toContain('AUCTION_UNSOLD')
    expect(state.phase).toBe('ROLL')
    expect(state.order[state.turn]).toBe('b')
  })
  it('the leading bidder leaves: the auction is cancelled, the starter continues their turn', () => {
    let state = standing()
    state = act(state, 'b', ACTIONS.AUCTION_BID, { raise: 5 }).state
    const left = leave(state, 'b').state
    expect(left.auction).toBeNull()
    expect(left.owners[6]).toBeUndefined()
    expect(left.phase).toBe('ACTION')
    expect(left.order[left.turn]).toBe('a')
  })
  it('another bidder leaves a realtime auction: it simply goes on', () => {
    const state = standing()
    const left = leave(state, 'c').state
    expect(left.auction).toMatchObject({ bidderId: 'a', bid: 5 })
    expect(left.phase).toBe('AUCTION')
    expect(settleAuction(left, T0 + 10_000).state.owners[6]).toBe('a')
  })
  it('turn-based: a player who leaves out of turn drops out of the order', () => {
    const state = standing({ auction: 'turns' }) // order: b, c, a; b to bid
    const left = leave(state, 'c').state
    expect(left.auction.order).toEqual(['b', 'a'])
    expect(left.auction.turnId).toBe('b')
  })
  it('turn-based: leaving on your own turn hands the turn on', () => {
    const state = standing({ auction: 'turns' })
    const left = leave(state, 'b').state
    expect(left.auction.turnId).toBe('c')
    expect(left.auction.order).toEqual(['c', 'a'])
  })
  it('turn-based: when nobody else can bid the leader wins', () => {
    const g = createGame(three, Math.random, { auction: 'turns' })
    g.players.a.pos = 6
    g.phase = 'ACTION'
    let state = act(g, 'a', ACTIONS.START_AUCTION).state // b to bid
    state = leave(state, 'b').state
    state = leave(state, 'c').state
    expect(state.phase).toBe('GAME_OVER') // a is alone
    expect(state.winnerId).toBe('a')
  })
  it('their open trades (and trades with them) are cancelled', () => {
    let g = createGame(three)
    g.owners[1] = 'b'
    g = act(g, 'b', ACTIONS.TRADE_CREATE, { toId: 'a', offer: { cash: 10, tiles: [] }, request: { cash: 0, tiles: [] } }).state
    g = act(g, 'c', ACTIONS.TRADE_CREATE, { toId: 'b', offer: { cash: 10, tiles: [] }, request: { cash: 0, tiles: [] } }).state
    g = act(g, 'a', ACTIONS.TRADE_CREATE, { toId: 'c', offer: { cash: 10, tiles: [] }, request: { cash: 0, tiles: [] } }).state
    const { state, events } = leave(g, 'b')
    expect(state.trades.map((t) => t.id)).toEqual([3])
    expect(events.filter((e) => e.type === 'TRADE_CANCELLED')).toHaveLength(2)
  })
})

describe('after leaving', () => {
  it('the player cannot do anything any more', () => {
    const g = createGame(three)
    g.phase = 'AUCTION' // anything that asks "who may act"
    const { state } = leave(createGame(three), 'b')
    for (const type of [ACTIONS.TRADE_CREATE, ACTIONS.AUCTION_BID, ACTIONS.AUCTION_PASS]) {
      expect(() => act(state, 'b', type, { toId: 'a', offer: { cash: 1, tiles: [] }, request: { cash: 0, tiles: [] }, raise: 5 })).toThrow()
    }
  })
  it('the public state marks them as left', () => {
    const { state } = leave(createGame(three), 'b')
    expect(toPublicState(state, 'a').players.b).toMatchObject({ bankrupt: true, left: true })
    expect(toPublicState(state, 'a').players.a.left).toBe(false)
  })
})

describe('joining a running game', () => {
  it('the new player gets the starting cash, no properties, a seat last in the order', () => {
    const g = createGame(two, Math.random, { startingCash: 2000 })
    g.owners[1] = 'a'
    const { state, events } = addPlayerToGame(g, { id: 'n', name: 'New', color: 'purple' })
    expect(state.players.n).toMatchObject({ id: 'n', name: 'New', color: 'purple', pos: 0, cash: 2000, jail: null, jailCards: 0, bankrupt: false })
    expect(state.order).toEqual(['a', 'b', 'n'])
    expect(state.owners).toEqual({ 1: 'a' })
    expect(events).toEqual([{ type: 'PLAYER_JOINED', playerId: 'n' }])
  })
  it('they play like everybody else when their turn comes', () => {
    let { state } = addPlayerToGame(createGame(two), { id: 'n', name: 'N', color: 'purple' })
    state.turn = 2
    expect(act(state, 'n', ACTIONS.ROLL_DICE).state.players.n.pos).toBeGreaterThan(0)
  })
  it('a player who was in this game can never come back as a player', () => {
    const left = leave(createGame(three), 'b').state
    expect(() => addPlayerToGame(left, { id: 'b', name: 'B', color: 'blue' })).toThrow('ALREADY_IN_GAME')
    expect(() => addPlayerToGame(createGame(three), { id: 'a', name: 'A', color: 'red' })).toThrow('ALREADY_IN_GAME')
  })
  it('not into a finished game', () => {
    const over = leave(createGame(two), 'a').state
    expect(() => addPlayerToGame(over, { id: 'n', name: 'N', color: 'purple' })).toThrow('GAME_OVER')
  })
  it('a seat can be refilled after someone left', () => {
    const left = leave(createGame(three), 'c').state
    const { state } = addPlayerToGame(left, { id: 'n', name: 'N', color: 'green' })
    expect(state.order.filter((id) => !state.players[id].bankrupt)).toEqual(['a', 'b', 'n'])
  })
})
