import { describe, it, expect } from 'vitest'
import { ACTIONS, DEFAULT_RULES } from '@monopoly/shared'
import { createGame, applyAction } from './index.js'
import { MAX_TRADES_PER_PLAYER } from './trades.js'
import { toPublicState } from '../game.serializer.js'

const players = [
  { id: 'a', name: 'A', color: 'red' },
  { id: 'b', name: 'B', color: 'blue' },
  { id: 'c', name: 'C', color: 'green' }
]
const act = (state, id, type, payload) => applyAction(state, id, { type, payload })
const create = (state, id, payload) => act(state, id, ACTIONS.TRADE_CREATE, payload)
const accept = (state, id, tradeId) => act(state, id, ACTIONS.TRADE_ACCEPT, { tradeId })
const decline = (state, id, tradeId) => act(state, id, ACTIONS.TRADE_DECLINE, { tradeId })
const cancel = (state, id, tradeId) => act(state, id, ACTIONS.TRADE_CANCEL, { tradeId })
const counter = (state, id, tradeId, payload) => act(state, id, ACTIONS.TRADE_COUNTER, { tradeId, ...payload })
const side = (cash = 0, tiles = [], jailCards = 0) => ({ cash, tiles, jailCards })
const proposal = (toId, offer = side(), request = side()) => ({ toId, offer, request })

// a owns tiles 1 and 6, b owns 8 and 12, nobody owns the rest; it is a's turn (phase ROLL)
function game(rules) {
  const g = createGame(players, Math.random, rules)
  Object.assign(g.owners, { 1: 'a', 6: 'a', 8: 'b', 12: 'b' })
  return g
}

describe('trading rule', () => {
  it('is on by default and can be switched off', () => {
    expect(DEFAULT_RULES.trading).toBe(true)
    const g = game({ trading: false })
    expect(() => create(g, 'a', proposal('b', side(10)))).toThrow('TRADING_DISABLED')
    expect(toPublicState(g, 'a').canTrade).toBe(false)
  })
})

describe('creating a trade', () => {
  it('can offer and request money and properties at once', () => {
    const { state, events } = create(game(), 'a', proposal('b', side(100, [6, 1]), side(50, [8])))
    expect(state.trades).toEqual([
      { id: 1, fromId: 'a', toId: 'b', offer: { cash: 100, tiles: [1, 6], jailCards: 0 }, request: { cash: 50, tiles: [8], jailCards: 0 } }
    ])
    expect(events).toEqual([
      { type: 'TRADE_CREATED', tradeId: 1, fromId: 'a', toId: 'b', offer: { cash: 100, tiles: [1, 6], jailCards: 0 }, request: { cash: 50, tiles: [8], jailCards: 0 } }
    ])
  })
  it('works for money only (a gift / a request) and for properties only', () => {
    expect(() => create(game(), 'a', proposal('b', side(200)))).not.toThrow()
    expect(() => create(game(), 'a', proposal('b', side(), side(200)))).not.toThrow()
    expect(() => create(game(), 'a', proposal('b', side(0, [1]), side(0, [8])))).not.toThrow()
  })
  it('any player can propose, also out of turn and in any phase but the auction', () => {
    const g = game()
    expect(() => create(g, 'b', proposal('c', side(10)))).not.toThrow() // a's turn
    for (const phase of ['ROLL', 'ACTION', 'DEBT']) {
      g.phase = phase
      expect(() => create(g, 'c', proposal('a', side(10)))).not.toThrow()
    }
  })
  it('numbers the trades one after another', () => {
    let { state } = create(game(), 'a', proposal('b', side(10)))
    state = create(state, 'b', proposal('a', side(10))).state
    expect(state.trades.map((t) => t.id)).toEqual([1, 2])
  })
  it('rejects empty, malformed and impossible trades', () => {
    const g = game()
    expect(() => create(g, 'a', proposal('b'))).toThrow('TRADE_EMPTY')
    expect(() => create(g, 'a', proposal('a', side(10)))).toThrow('INVALID_TRADE')
    expect(() => create(g, 'a', proposal('zed', side(10)))).toThrow('INVALID_TRADE')
    expect(() => create(g, 'a', proposal('b', side(-5)))).toThrow('INVALID_TRADE')
    expect(() => create(g, 'a', proposal('b', side(1.5)))).toThrow('INVALID_TRADE')
    expect(() => create(g, 'a', proposal('b', side(0, [1, 1])))).toThrow('INVALID_TRADE')
    expect(() => create(g, 'a', proposal('b', side(0, ['1'])))).toThrow('INVALID_TRADE')
    expect(() => create(g, 'zed', proposal('b', side(10)))).toThrow('NOT_IN_GAME')
  })
  it('only properties the right player owns, and only real properties', () => {
    const g = game()
    expect(() => create(g, 'a', proposal('b', side(0, [8])))).toThrow('TRADE_NOT_OWNER') // b's tile
    expect(() => create(g, 'a', proposal('b', side(0, [1]), side(0, [6])))).toThrow('TRADE_NOT_OWNER')
    expect(() => create(g, 'a', proposal('b', side(0, [3])))).toThrow('TRADE_NOT_OWNER') // unowned
    expect(() => create(g, 'a', proposal('b', side(0, [2])))).toThrow('NOT_PURCHASABLE_ASSET')
    expect(() => create(g, 'a', proposal('b', side(0, [99])))).toThrow('NOT_PURCHASABLE_ASSET')
  })
  it("neither side can promise money it doesn't have", () => {
    const g = game()
    g.players.a.cash = 100
    g.players.b.cash = 50
    expect(() => create(g, 'a', proposal('b', side(101)))).toThrow('TRADE_PROPOSER_LACKS_CASH')
    expect(() => create(g, 'a', proposal('b', side(100), side(51)))).toThrow('TRADE_RECIPIENT_LACKS_CASH')
    expect(() => create(g, 'a', proposal('b', side(100), side(50)))).not.toThrow()
  })
  it('properties of a colour set with buildings cannot be traded', () => {
    const g = game()
    g.owners[3] = 'a' // a owns the whole brown set
    g.buildings = { 3: 1 }
    expect(() => create(g, 'a', proposal('b', side(0, [1])))).toThrow('TRADE_HAS_BUILDINGS')
    expect(() => create(g, 'b', proposal('a', side(), side(0, [1])))).toThrow('TRADE_HAS_BUILDINGS')
  })
  it(`one player can have at most ${MAX_TRADES_PER_PLAYER} open proposals`, () => {
    let g = game()
    for (let i = 0; i < MAX_TRADES_PER_PLAYER; i++) g = create(g, 'a', proposal('b', side(10))).state
    expect(toPublicState(g, 'a').canTrade).toBe(false)
    expect(() => create(g, 'a', proposal('b', side(10)))).toThrow('TOO_MANY_TRADES')
    expect(() => create(g, 'b', proposal('a', side(10)))).not.toThrow()
  })
  it('is not possible during an auction', () => {
    const g = game()
    g.phase = 'AUCTION'
    expect(() => create(g, 'a', proposal('b', side(10)))).toThrow('AUCTION_IN_PROGRESS')
    expect(toPublicState(g, 'a').canTrade).toBe(false)
  })
})

describe('answering a trade', () => {
  const open = () => create(game(), 'a', proposal('b', side(100, [1]), side(30, [8]))).state

  it('accepting swaps the money and the properties', () => {
    const { state, events } = accept(open(), 'b', 1)
    expect(state.owners).toMatchObject({ 1: 'b', 6: 'a', 8: 'a', 12: 'b' })
    expect(state.players.a.cash).toBe(1500 - 100 + 30)
    expect(state.players.b.cash).toBe(1500 + 100 - 30)
    expect(state.trades).toEqual([])
    expect(events[0]).toMatchObject({ type: 'TRADE_ACCEPTED', tradeId: 1, fromId: 'a', toId: 'b' })
  })
  it('works out of turn too', () => {
    expect(accept(open(), 'b', 1).state.phase).toBe('ROLL') // it was a's turn all along
  })
  it('only the recipient can accept or decline', () => {
    const g = open()
    expect(() => accept(g, 'a', 1)).toThrow('NOT_TRADE_RECIPIENT')
    expect(() => accept(g, 'c', 1)).toThrow('NOT_TRADE_RECIPIENT')
    expect(() => decline(g, 'a', 1)).toThrow('NOT_TRADE_RECIPIENT')
    expect(() => decline(g, 'c', 1)).toThrow('NOT_TRADE_RECIPIENT')
  })
  it('declining removes the trade and changes nothing else', () => {
    const { state, events } = decline(open(), 'b', 1)
    expect(state.trades).toEqual([])
    expect(state.owners).toMatchObject({ 1: 'a', 8: 'b' })
    expect(events).toEqual([{ type: 'TRADE_DECLINED', tradeId: 1, playerId: 'b' }])
  })
  it('only the proposer can cancel', () => {
    const g = open()
    expect(() => cancel(g, 'b', 1)).toThrow('NOT_TRADE_PROPOSER')
    expect(() => cancel(g, 'c', 1)).toThrow('NOT_TRADE_PROPOSER')
    const { state, events } = cancel(g, 'a', 1)
    expect(state.trades).toEqual([])
    expect(events).toEqual([{ type: 'TRADE_CANCELLED', tradeId: 1, playerId: 'a', reason: 'cancelled' }])
  })
  it('unknown trades are reported', () => {
    expect(() => accept(open(), 'b', 99)).toThrow('TRADE_NOT_FOUND')
    expect(() => accept(open(), 'b', undefined)).toThrow('TRADE_NOT_FOUND')
  })
  it('accepting re-checks the money: the trade stays open until it can be paid', () => {
    const g = open()
    g.players.b.cash = 20 // b can no longer pay the $30 that a asked for
    expect(() => accept(g, 'b', 1)).toThrow('TRADE_RECIPIENT_LACKS_CASH')
    g.players.b.cash = 30
    expect(accept(g, 'b', 1).state.owners[1]).toBe('b')
  })
  it('accepting re-checks buildings built after the proposal', () => {
    const g = open()
    g.owners[3] = 'a'
    g.buildings = { 3: 1 }
    expect(() => accept(g, 'b', 1)).toThrow('TRADE_HAS_BUILDINGS')
  })
  it('accept, decline and cancel are all blocked during an auction', () => {
    const g = open()
    g.phase = 'AUCTION'
    expect(() => accept(g, 'b', 1)).toThrow('AUCTION_IN_PROGRESS')
    expect(() => decline(g, 'b', 1)).toThrow('AUCTION_IN_PROGRESS')
    expect(() => cancel(g, 'a', 1)).toThrow('AUCTION_IN_PROGRESS')
  })
  it('money from a trade can pay off a debt', () => {
    const g = create(game(), 'b', proposal('a', side(150))).state
    g.phase = 'DEBT'
    g.players.a.cash = 0
    g.debt = { playerId: 'a', amount: 100, creditorId: null, resume: null }
    const { state } = accept(g, 'a', 1)
    expect(state.phase).toBe('ACTION')
    expect(state.debt).toBeNull()
    expect(state.players.a.cash).toBe(50)
  })
})

describe('trades that stop being possible are cancelled', () => {
  it('when the offered property is sold', () => {
    let g = create(game(), 'a', proposal('b', side(0, [1]))).state
    g.phase = 'ACTION'
    const { state, events } = act(g, 'a', ACTIONS.SELL_ASSET, { tileId: 1 })
    expect(state.trades).toEqual([])
    expect(events).toContainEqual({ type: 'TRADE_CANCELLED', tradeId: 1, reason: 'invalid' })
  })
  it('when the same property is traded away in another trade', () => {
    let g = create(game(), 'a', proposal('b', side(0, [1]))).state
    g = create(g, 'a', proposal('c', side(0, [1]))).state
    const { state, events } = accept(g, 'c', 2)
    expect(state.trades).toEqual([])
    expect(events.map((e) => e.type)).toEqual(['TRADE_ACCEPTED', 'TRADE_CANCELLED'])
    expect(events[1]).toMatchObject({ tradeId: 1, reason: 'invalid' })
  })
  it('when a player goes bankrupt', () => {
    let g = create(game(), 'a', proposal('b', side(10))).state
    g = create(g, 'c', proposal('b', side(10))).state
    g.phase = 'DEBT'
    g.debt = { playerId: 'a', amount: 9999, creditorId: 'b', resume: null }
    const { state, events } = act(g, 'a', ACTIONS.DECLARE_BANKRUPTCY)
    expect(state.trades.map((t) => t.id)).toEqual([2])
    expect(events).toContainEqual({ type: 'TRADE_CANCELLED', tradeId: 1, reason: 'invalid' })
  })
  it('but not just because cash changed (that is checked on accept)', () => {
    const g = create(game(), 'a', proposal('b', side(100))).state
    g.players.a.cash = 10
    const { state } = act(g, 'c', ACTIONS.TRADE_CREATE, proposal('b', side(1)))
    expect(state.trades.map((t) => t.id)).toEqual([1, 2])
  })
})

describe('public state', () => {
  it('shows every trade to every player with what each viewer may do', () => {
    const g = create(game(), 'a', proposal('b', side(100, [1]), side(0, [8]))).state
    const asA = toPublicState(g, 'a')
    const asB = toPublicState(g, 'b')
    const asC = toPublicState(g, 'c')
    expect(asC.trades).toHaveLength(1)
    expect(asC.trades[0]).toMatchObject({ id: 1, fromId: 'a', toId: 'b', offer: { cash: 100, tiles: [1], jailCards: 0 }, request: { cash: 0, tiles: [8], jailCards: 0 }, problem: null })
    expect(asA.trades[0]).toMatchObject({ canCancel: true, canAccept: false, canDecline: false })
    expect(asB.trades[0]).toMatchObject({ canCancel: false, canAccept: true, canDecline: true })
    expect(asC.trades[0]).toMatchObject({ canCancel: false, canAccept: false, canDecline: false })
  })
  it('explains why a trade cannot be accepted right now', () => {
    const g = create(game(), 'a', proposal('b', side(), side(30))).state
    g.players.b.cash = 5
    const asB = toPublicState(g, 'b')
    expect(asB.trades[0]).toMatchObject({ problem: 'TRADE_RECIPIENT_LACKS_CASH', canAccept: false, canDecline: true })
  })
  it('nothing can be done during an auction', () => {
    const g = create(game(), 'a', proposal('b', side(10))).state
    g.phase = 'AUCTION'
    expect(toPublicState(g, 'b').trades[0]).toMatchObject({ canAccept: false, canDecline: false })
  })
  it('marks which properties can be traded', () => {
    const g = game()
    g.owners[3] = 'a'
    g.buildings = { 1: 1 }
    const assets = toPublicState(g, 'b').assets
    expect(assets.find((x) => x.id === 1).tradable).toBe(false)
    expect(assets.find((x) => x.id === 3).tradable).toBe(false) // same colour set
    expect(assets.find((x) => x.id === 8).tradable).toBe(true)
  })
})

describe('counter-offers', () => {
  // a offers tile 1 + $100 and asks tile 8 from b
  const open = () => create(game(), 'a', proposal('b', side(100, [1]), side(0, [8]))).state

  it('declines the proposal and sends a new one to the original proposer in one step', () => {
    const { state, events } = counter(open(), 'b', 1, { offer: side(0, [8]), request: side(40, [1]) })
    expect(state.trades).toEqual([
      { id: 2, fromId: 'b', toId: 'a', offer: { cash: 0, tiles: [8], jailCards: 0 }, request: { cash: 40, tiles: [1], jailCards: 0 } }
    ])
    expect(events.map((e) => e.type)).toEqual(['TRADE_DECLINED', 'TRADE_CREATED'])
    expect(events[0]).toEqual({ type: 'TRADE_DECLINED', tradeId: 1, playerId: 'b', countered: true })
    expect(events[1]).toMatchObject({ tradeId: 2, fromId: 'b', toId: 'a' })
  })
  it('the original proposer can then accept it', () => {
    const { state } = counter(open(), 'b', 1, { offer: side(0, [8]), request: side(40, [1]) })
    const done = accept(state, 'a', 2).state
    expect(done.owners).toMatchObject({ 1: 'b', 8: 'a' })
    expect(done.players.a.cash).toBe(1460) // a pays the $40 that b asked for
    expect(done.players.b.cash).toBe(1540)
  })
  it('the partner cannot be changed (a toId in the payload is ignored)', () => {
    const { state } = counter(open(), 'b', 1, { toId: 'c', offer: side(10), request: side() })
    expect(state.trades[0].toId).toBe('a')
  })
  it('only the recipient can counter, and only an existing trade', () => {
    const g = open()
    expect(() => counter(g, 'a', 1, { offer: side(10), request: side() })).toThrow('NOT_TRADE_RECIPIENT')
    expect(() => counter(g, 'c', 1, { offer: side(10), request: side() })).toThrow('NOT_TRADE_RECIPIENT')
    expect(() => counter(g, 'b', 99, { offer: side(10), request: side() })).toThrow('TRADE_NOT_FOUND')
  })
  it('is all or nothing: an invalid counter-offer leaves the old proposal open', () => {
    const g = open()
    expect(() => counter(g, 'b', 1, { offer: side(0, [1]), request: side() })).toThrow('TRADE_NOT_OWNER') // 1 is a's
    expect(() => counter(g, 'b', 1, { offer: side(), request: side() })).toThrow('TRADE_EMPTY')
    expect(g.trades.map((t) => t.id)).toEqual([1])
  })
  it('respects the limit of open proposals', () => {
    let g = open()
    for (let i = 0; i < MAX_TRADES_PER_PLAYER; i++) g = create(g, 'b', proposal('c', side(10))).state
    expect(() => counter(g, 'b', 1, { offer: side(10), request: side() })).toThrow('TOO_MANY_TRADES')
    expect(g.trades.some((t) => t.id === 1)).toBe(true)
  })
  it('is blocked during an auction', () => {
    const g = open()
    g.phase = 'AUCTION'
    expect(() => counter(g, 'b', 1, { offer: side(10), request: side() })).toThrow('AUCTION_IN_PROGRESS')
  })
  it('is offered only to the recipient', () => {
    const g = open()
    expect(toPublicState(g, 'b').trades[0].canCounter).toBe(true)
    expect(toPublicState(g, 'a').trades[0].canCounter).toBe(false)
    expect(toPublicState(g, 'c').trades[0].canCounter).toBe(false)
  })
})

describe('Get Out of Jail Free cards in trades', () => {
  const withCards = () => {
    const g = game()
    g.players.a.jailCards = 1
    g.players.a.jailCardIds = ['chance.jail_free']
    g.players.b.jailCards = 1
    g.players.b.jailCardIds = ['chest.jail_free']
    return g
  }
  it('can be offered, requested and swapped', () => {
    const g = create(withCards(), 'a', proposal('b', side(0, [], 1), side(0, [], 1))).state
    const done = accept(g, 'b', 1).state
    expect(done.players.a.jailCards).toBe(1)
    expect(done.players.b.jailCards).toBe(1)
    expect(done.players.a.jailCardIds).toEqual(['chest.jail_free'])
    expect(done.players.b.jailCardIds).toEqual(['chance.jail_free'])
  })
  it('a card alone is a valid trade and changes hands with its deck id', () => {
    const g = create(withCards(), 'a', proposal('b', side(0, [], 1))).state
    const done = accept(g, 'b', 1).state
    expect(done.players.a.jailCards).toBe(0)
    expect(done.players.b.jailCards).toBe(2)
    expect(done.players.b.jailCardIds).toEqual(['chest.jail_free', 'chance.jail_free'])
  })
  it('both parties must really own the cards', () => {
    const g = game()
    expect(() => create(g, 'a', proposal('b', side(0, [], 1)))).toThrow('TRADE_NO_JAIL_CARD')
    expect(() => create(g, 'a', proposal('b', side(), side(0, [], 1)))).toThrow('TRADE_NO_JAIL_CARD')
    expect(() => create(withCards(), 'a', proposal('b', side(0, [], 2)))).toThrow('TRADE_NO_JAIL_CARD')
  })
  it('accepting re-checks that the card is still there', () => {
    const g = create(withCards(), 'a', proposal('b', side(0, [], 1))).state
    g.players.a.jailCards = 0
    expect(() => accept(g, 'b', 1)).toThrow('TRADE_NO_JAIL_CARD')
  })
  it('a traded card returns to its own deck when used by the new owner', () => {
    let g = withCards()
    g.secret.decks.chance = g.secret.decks.chance.filter((id) => id !== 'chance.jail_free')
    g = create(g, 'a', proposal('b', side(0, [], 1))).state
    g = accept(g, 'b', 1).state
    g.turn = 1
    g.players.b.jail = { turns: 0 }
    g.players.b.pos = 10
    const used = act(g, 'b', ACTIONS.USE_JAIL_CARD).state
    expect(used.players.b.jailCards).toBe(1)
    expect(used.secret.decks.chance.at(-1)).toBe('chance.jail_free')
  })
  it('malformed counts are rejected', () => {
    expect(() => create(withCards(), 'a', proposal('b', side(0, [], -1)))).toThrow('INVALID_TRADE')
    expect(() => create(withCards(), 'a', proposal('b', side(0, [], 0.5)))).toThrow('INVALID_TRADE')
  })
})
