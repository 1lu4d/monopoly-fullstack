import { describe, it, expect } from 'vitest'
import { ACTIONS, DEFAULT_RULES } from '@monopoly/shared'
import { createGame, applyAction, settleAuction, isAuctionDue } from './index.js'
import { createRules } from './settings.js'
import { toPublicState } from '../game.serializer.js'

const three = [
  { id: 'a', name: 'A', color: 'red' },
  { id: 'b', name: 'B', color: 'blue' },
  { id: 'c', name: 'C', color: 'green' }
]
const two = three.slice(0, 2)
const T0 = 1_000_000
const dice = (...values) => {
  const queue = values.map((v) => (v - 1) / 6 + 0.01)
  return () => queue.shift()
}
const act = (state, id, type, payload, now = T0) => applyAction(state, id, { type, payload }, undefined, now)
const bid = (state, id, raise, now = T0) => act(state, id, ACTIONS.AUCTION_BID, { raise }, now)
const pass = (state, id) => act(state, id, ACTIONS.AUCTION_PASS)

// player a stands on the unowned tile 6 (Oriental Avenue, $100), phase ACTION
function standing(players = three, rules = {}) {
  const g = createGame(players, Math.random, rules)
  g.players.a.pos = 6
  g.phase = 'ACTION'
  return g
}
const started = (players, rules, now = T0) => act(standing(players, rules), 'a', ACTIONS.START_AUCTION, undefined, now)

describe('auction rules', () => {
  it('default to a realtime auction with a 10 second clock', () => {
    expect(DEFAULT_RULES).toMatchObject({ auction: 'realtime', auctionSeconds: 10 })
    expect(createRules({ auction: 'turns' }).auction).toBe('turns')
    expect(() => createRules({ auction: 'dutch' })).toThrow('INVALID_RULES')
    expect(() => createRules({ auctionSeconds: 7 })).toThrow('INVALID_RULES')
  })
})

describe('starting an auction', () => {
  it('is a button press: landing without enough cash does NOT start one by itself', () => {
    const g = createGame(three)
    g.players.a.cash = 10
    const { state } = applyAction(g, 'a', { type: ACTIONS.ROLL_DICE }, dice(2, 4), T0) // -> tile 6
    expect(state.phase).toBe('ACTION')
    expect(state.auction).toBeNull()
  })
  it('works with or without enough cash', () => {
    const poor = standing()
    poor.players.a.cash = 0
    expect(act(poor, 'a', ACTIONS.START_AUCTION).state.phase).toBe('AUCTION')
    expect(started().state.phase).toBe('AUCTION')
  })
  it('opens a realtime auction with the clock running', () => {
    const { state, events } = started()
    expect(state.auction).toMatchObject({ tileId: 6, starterId: 'a', mode: 'realtime', bid: 5, bidderId: 'a', endsAt: T0 + 10_000 })
    expect(state.auctioned).toBe(true)
    expect(events[0]).toMatchObject({ type: 'AUCTION_STARTED', tileId: 6, starterId: 'a', mode: 'realtime' })
    expect(events[1]).toEqual({ type: 'AUCTION_BID', playerId: 'a', raise: 5, bid: 5, opening: true })
  })
  it('only the current player, only on an unowned property they stand on', () => {
    expect(() => act(standing(), 'b', ACTIONS.START_AUCTION)).toThrow('NOT_YOUR_TURN')
    const owned = standing()
    owned.owners[6] = 'b'
    expect(() => act(owned, 'a', ACTIONS.START_AUCTION)).toThrow('ASSET_OWNED')
    const elsewhere = standing()
    elsewhere.players.a.pos = 7
    expect(() => act(elsewhere, 'a', ACTIONS.START_AUCTION)).toThrow('NOT_LANDED_ON_ASSET')
    const roll = standing()
    roll.phase = 'ROLL'
    expect(() => act(roll, 'a', ACTIONS.START_AUCTION)).toThrow('WRONG_PHASE')
  })
  it('one purchase OR auction per landing: no buy -> sell -> auction loops', () => {
    const bought = act(standing(), 'a', ACTIONS.BUY_ASSET, { tileId: 6 }).state
    const sold = act(bought, 'a', ACTIONS.SELL_ASSET, { tileId: 6 }).state
    expect(() => act(sold, 'a', ACTIONS.START_AUCTION)).toThrow('ALREADY_BOUGHT')
    expect(() => act(sold, 'a', ACTIONS.BUY_ASSET, { tileId: 6 })).toThrow('ALREADY_BOUGHT')
  })
  it('after an unsold auction the property cannot be bought or auctioned again on the same landing', () => {
    const g = standing()
    g.players.a.cash = 4 // can't even open: the auction ends unsold
    const { state } = settleAuction(act(g, 'a', ACTIONS.START_AUCTION).state, T0 + 10_000)
    expect(state.phase).toBe('ACTION')
    expect(state.owners[6]).toBeUndefined()
    expect(() => act(state, 'a', ACTIONS.BUY_ASSET, { tileId: 6 })).toThrow('ALREADY_AUCTIONED')
    expect(() => act(state, 'a', ACTIONS.START_AUCTION)).toThrow('ALREADY_AUCTIONED')
  })
  it('a new roll allows buying / auctioning again', () => {
    const { state } = settleAuction(started().state, T0 + 10_000)
    state.phase = 'ROLL'
    const rolled = applyAction(state, 'a', { type: ACTIONS.ROLL_DICE }, dice(1, 2), T0).state
    expect(rolled.auctioned).toBe(false)
  })
  it('can be turned off: no button, "end turn" just ends the turn', () => {
    const g = standing(three, { auction: 'off' })
    expect(() => act(g, 'a', ACTIONS.START_AUCTION)).toThrow('AUCTION_DISABLED')
    const { state } = act(g, 'a', ACTIONS.END_TURN)
    expect(state.phase).toBe('ROLL')
    expect(state.order[state.turn]).toBe('b')
    expect(toPublicState(g, 'a').canAuction).toBe(false)
  })
})

describe('refusing to buy = ending the turn on an unowned property', () => {
  it('"end turn" opens the auction instead of ending the turn', () => {
    const { state, events } = act(standing(), 'a', ACTIONS.END_TURN)
    expect(state.phase).toBe('AUCTION')
    expect(state.order[state.turn]).toBe('a')
    expect(events.map((e) => e.type)).toEqual(['AUCTION_STARTED', 'AUCTION_BID'])
  })
  it('after the auction the player can end the turn normally', () => {
    const { state } = settleAuction(act(standing(), 'a', ACTIONS.END_TURN).state, T0 + 10_000)
    const ended = act(state, 'a', ACTIONS.END_TURN).state
    expect(ended.order[ended.turn]).toBe('b')
  })
  it('ending the turn on an owned property, a card tile or after buying is unchanged', () => {
    const owned = standing()
    owned.owners[6] = 'b'
    expect(act(owned, 'a', ACTIONS.END_TURN).state.phase).toBe('ROLL')
    const chance = standing()
    chance.players.a.pos = 7
    expect(act(chance, 'a', ACTIONS.END_TURN).state.phase).toBe('ROLL')
    const bought = act(standing(), 'a', ACTIONS.BUY_ASSET, { tileId: 6 }).state
    expect(act(bought, 'a', ACTIONS.END_TURN).state.phase).toBe('ROLL')
  })
})

describe('the mandatory-auction rule', () => {
  it('is on by default: ending the turn without buying opens the auction', () => {
    expect(DEFAULT_RULES.auctionMandatory).toBe(true)
    expect(act(standing(), 'a', ACTIONS.END_TURN).state.phase).toBe('AUCTION')
  })
  it('when switched off, ending the turn just ends it and the property stays unowned', () => {
    const { state, events } = act(standing(three, { auctionMandatory: false }), 'a', ACTIONS.END_TURN)
    expect(state.phase).toBe('ROLL')
    expect(state.order[state.turn]).toBe('b')
    expect(state.auction).toBeNull()
    expect(state.owners[6]).toBeUndefined()
    expect(events.map((e) => e.type)).not.toContain('AUCTION_STARTED')
  })
  it('when switched off, the Auction button still works', () => {
    const g = standing(three, { auctionMandatory: false })
    expect(act(g, 'a', ACTIONS.START_AUCTION).state.phase).toBe('AUCTION')
  })
  it('works the same for the turn-based auction', () => {
    const g = standing(three, { auction: 'turns', auctionMandatory: false })
    expect(act(g, 'a', ACTIONS.END_TURN).state.phase).toBe('ROLL')
    expect(act(standing(three, { auction: 'turns' }), 'a', ACTIONS.END_TURN).state.phase).toBe('AUCTION')
  })
  it('games saved before the rule existed keep the old behaviour (auction is mandatory)', () => {
    const g = standing()
    delete g.rules.auctionMandatory
    expect(act(g, 'a', ACTIONS.END_TURN).state.phase).toBe('AUCTION')
  })
  it('only true / false are valid values', () => {
    expect(() => createRules({ auctionMandatory: 'yes' })).toThrow('INVALID_RULES')
    expect(createRules({ auctionMandatory: false }).auctionMandatory).toBe(false)
  })
})

describe('realtime bidding', () => {
  it('anyone can bid, in any order, raising the price by 5 / 50 / 100', () => {
    let { state } = started()
    state = bid(state, 'b', 5).state
    state = bid(state, 'c', 50).state
    state = bid(state, 'a', 100).state // the starter may bid too, once someone has outbid them
    expect(state.auction).toMatchObject({ bid: 160, bidderId: 'a' }) // 5 (opening) + 5 + 50 + 100
  })
  it('every bid restarts the clock', () => {
    let { state } = started()
    const { state: after, events } = bid(state, 'b', 5, T0 + 8_000)
    expect(after.auction.endsAt).toBe(T0 + 18_000)
    expect(events).toEqual([{ type: 'AUCTION_BID', playerId: 'b', raise: 5, bid: 10 }])
  })
  it('rejects bad raises, bids over your cash and bids from the highest bidder', () => {
    const { state } = started()
    expect(() => bid(state, 'b', 7)).toThrow('INVALID_RAISE')
    expect(() => bid(state, 'b', undefined)).toThrow('INVALID_RAISE')
    state.players.b.cash = 4
    expect(() => bid(state, 'b', 5)).toThrow('INSUFFICIENT_CASH')
    const high = bid(state, 'c', 5).state
    expect(() => bid(high, 'c', 5)).toThrow('ALREADY_HIGHEST')
  })
  it('cannot bid more than you have in total (raises add up)', () => {
    let { state } = started()
    state.players.b.cash = 65
    state = bid(state, 'b', 50).state // 55
    state = bid(state, 'c', 5).state // 60
    expect(() => bid(state, 'b', 50)).toThrow('INSUFFICIENT_CASH') // 60 + 50 > 65
    expect(bid(state, 'b', 5).state.auction.bid).toBe(65)
  })
  it('a bid after the clock ran out is rejected', () => {
    const { state } = started()
    expect(() => bid(state, 'b', 5, T0 + 10_000)).toThrow('AUCTION_ENDED')
  })
  it('outsiders and bankrupt players cannot bid', () => {
    const { state } = started()
    expect(() => bid(state, 'zed', 5)).toThrow('NOT_IN_GAME')
    state.players.b.bankrupt = true
    expect(() => bid(state, 'b', 5)).toThrow('NOT_IN_GAME')
  })
  it('there is no passing in realtime mode', () => {
    expect(() => pass(started().state, 'b')).toThrow('PASS_NOT_ALLOWED')
  })
})

describe('settling a realtime auction', () => {
  it('does nothing before the clock runs out', () => {
    const { state } = started()
    expect(isAuctionDue(state, T0 + 9_999)).toBe(false)
    expect(settleAuction(state, T0 + 9_999)).toBeNull()
  })
  it('the highest bidder pays the bank and gets the property; the turn goes on', () => {
    let { state } = started()
    state = bid(state, 'b', 50).state
    state = bid(state, 'c', 100).state // 5 + 50 + 100 = 155
    const settled = settleAuction(state, T0 + 10_000)
    expect(settled.events).toEqual([{ type: 'AUCTION_WON', playerId: 'c', tileId: 6, price: 155 }])
    expect(settled.state.owners[6]).toBe('c')
    expect(settled.state.players.c.cash).toBe(1345)
    expect(settled.state.auction).toBeNull()
    expect(settled.state.phase).toBe('ACTION')
    expect(settled.state.order[settled.state.turn]).toBe('a')
  })
  it('nobody outbids the opening bid: the starter gets the property for $5', () => {
    const settled = settleAuction(started().state, T0 + 10_000)
    expect(settled.events).toEqual([{ type: 'AUCTION_WON', playerId: 'a', tileId: 6, price: 5 }])
    expect(settled.state.owners[6]).toBe('a')
    expect(settled.state.players.a.cash).toBe(1495)
  })
  it('only a starter who cannot afford $5 can leave it unsold', () => {
    const g = standing()
    g.players.a.cash = 4
    const { state } = act(g, 'a', ACTIONS.START_AUCTION)
    expect(state.auction).toMatchObject({ bid: 0, bidderId: null })
    const settled = settleAuction(state, T0 + 10_000)
    expect(settled.events).toEqual([{ type: 'AUCTION_UNSOLD', tileId: 6 }])
    expect(settled.state.owners[6]).toBeUndefined()
  })
  it('the starter who wins their own auction still cannot re-buy or flip it', () => {
    const { state } = started()
    const won = settleAuction(state, T0 + 10_000).state
    expect(won.owners[6]).toBe('a')
    const sold = act(won, 'a', ACTIONS.SELL_ASSET, { tileId: 6 }).state
    expect(() => act(sold, 'a', ACTIONS.BUY_ASSET, { tileId: 6 })).toThrow('ALREADY_AUCTIONED')
  })
  it('a winner who is not the current player cannot sell it (not their turn)', () => {
    let { state } = started()
    state = bid(state, 'b', 5).state
    const won = settleAuction(state, T0 + 10_000).state
    expect(() => act(won, 'b', ACTIONS.SELL_ASSET, { tileId: 6 })).toThrow('NOT_YOUR_TURN')
  })
})

describe('everything else is locked while an auction runs (backend enforced)', () => {
  const locked = [
    [ACTIONS.ROLL_DICE, undefined],
    [ACTIONS.END_TURN, undefined],
    [ACTIONS.BUY_ASSET, { tileId: 6 }],
    [ACTIONS.START_AUCTION, undefined],
    [ACTIONS.SELL_ASSET, { tileId: 1 }],
    [ACTIONS.BUILD, { tileId: 1 }],
    [ACTIONS.SELL_BUILDING, { tileId: 1 }],
    [ACTIONS.PAY_JAIL_FINE, undefined],
    [ACTIONS.USE_JAIL_CARD, undefined],
    [ACTIONS.DECLARE_BANKRUPTCY, undefined]
  ]
  it.each(locked)('%s is rejected', (type, payload) => {
    const { state } = started()
    state.owners[1] = 'a'
    expect(() => act(state, 'a', type, payload)).toThrow()
  })
  it('bids are rejected when no auction is running', () => {
    expect(() => bid(standing(), 'b', 5)).toThrow('WRONG_PHASE')
  })
})

describe('turn-based auction', () => {
  const turns = { auction: 'turns' }
  it('starts with the player after the starter; the starter bids last', () => {
    const { state } = started(three, turns)
    expect(state.auction).toMatchObject({ mode: 'turns', order: ['b', 'c', 'a'], turnId: 'b', passed: [], bid: 5, bidderId: 'a' })
    expect(state.auction.endsAt).toBeUndefined()
  })
  it('only the player whose turn it is can bid or pass', () => {
    const { state } = started(three, turns)
    expect(() => bid(state, 'c', 5)).toThrow('NOT_YOUR_TURN')
    expect(() => pass(state, 'a')).toThrow('NOT_YOUR_TURN')
  })
  it('the turn passes round the table; the highest bidder is not asked again', () => {
    let { state } = started(three, turns)
    state = bid(state, 'b', 5).state
    expect(state.auction.turnId).toBe('c')
    state = bid(state, 'c', 50).state
    expect(state.auction.turnId).toBe('a')
    state = pass(state, 'a').state
    expect(state.auction.turnId).toBe('b') // c is the highest bidder and is skipped
    state = pass(state, 'b').state
    expect(state.phase).toBe('ACTION') // only the highest bidder is left
    expect(state.owners[6]).toBe('c')
    expect(state.players.c.cash).toBe(1500 - 60) // 5 (opening) + 5 + 50
  })
  it('everyone else passing: the starter gets it for the opening bid', () => {
    let { state } = started(three, turns)
    state = pass(state, 'b').state
    const done = pass(state, 'c')
    expect(done.events.at(-1)).toEqual({ type: 'AUCTION_WON', playerId: 'a', tileId: 6, price: 5 })
    expect(done.state.owners[6]).toBe('a')
    expect(done.state.phase).toBe('ACTION')
  })
  it('players who cannot afford the smallest raise are passed automatically', () => {
    const g = standing(three, turns)
    g.players.c.cash = 3
    let { state } = act(g, 'a', ACTIONS.START_AUCTION)
    state = bid(state, 'b', 5).state
    expect(state.auction.passed).toEqual(['c'])
    expect(state.auction.turnId).toBe('a')
  })
  it('ends right away when the last player who could bid has bid', () => {
    const g = standing(two, turns)
    let { state } = act(g, 'a', ACTIONS.START_AUCTION)
    state = bid(state, 'b', 5).state
    expect(state.auction.turnId).toBe('a')
    expect(pass(state, 'a').state.owners[6]).toBe('b')
  })
  it('passing is the only way out; bids still cannot exceed cash', () => {
    const { state } = started(three, turns)
    state.players.b.cash = 5
    expect(() => bid(state, 'b', 50)).toThrow('INSUFFICIENT_CASH')
  })
})

describe('public state', () => {
  it('shows the Auction button only when it is allowed', () => {
    const g = standing()
    expect(toPublicState(g, 'a').canAuction).toBe(true)
    expect(toPublicState(g, 'b').canAuction).toBe(false)
    g.hasBought = true
    expect(toPublicState(g, 'a').canAuction).toBe(false)
  })
  it('describes the running auction for each viewer', () => {
    let { state } = started()
    state = bid(state, 'b', 5).state
    const a = toPublicState(state, 'a', T0 + 3_000)
    expect(a.auction).toMatchObject({ mode: 'realtime', tileId: 6, bid: 10, bidderId: 'b', endsAt: T0 + 10_000, myRaises: [5, 50, 100], canPass: false })
    expect(a.serverTime).toBe(T0 + 3_000)
    expect(toPublicState(state, 'b', T0 + 3_000).auction.myRaises).toEqual([]) // highest bidder
    expect(toPublicState(state, 'a', T0 + 10_000).auction.myRaises).toEqual([]) // too late
    state.players.c.cash = 20
    expect(toPublicState(state, 'c', T0).auction.myRaises).toEqual([5, 50, 100].filter((r) => r + 10 <= 20))
  })
  it('turn mode: canPass only for the player on turn', () => {
    const { state } = started(three, { auction: 'turns' })
    expect(toPublicState(state, 'b').auction).toMatchObject({ canPass: true, turnId: 'b' })
    expect(toPublicState(state, 'c').auction.canPass).toBe(false)
    expect(toPublicState(state, 'c').auction.myRaises).toEqual([])
  })
  it('never exposes server internals', () => {
    const { state } = started()
    const json = JSON.stringify(toPublicState(state, 'a'))
    expect(json).not.toContain('secret')
    expect(json).not.toContain('decks')
  })
})
