import { describe, it, expect } from 'vitest'
import { ACTIONS, RULE_OPTIONS, DEFAULT_RULES } from '@monopoly/shared'
import { BOARD } from './board.js'
import { createGame, applyAction } from './index.js'
import { createRules } from './settings.js'
import { toPublicState } from '../game.serializer.js'

const players = [
  { id: 'a', name: 'A', color: 'red' },
  { id: 'b', name: 'B', color: 'blue' }
]
const dice = (...values) => {
  const queue = values.map((v) => (v - 1) / 6 + 0.01)
  return () => queue.shift()
}
const act = (state, id, type, payload, rng) => applyAction(state, id, { type, payload }, rng)
const build = (state, tileId, id = 'a') => act(state, id, ACTIONS.BUILD, { tileId })
const sellBuilding = (state, tileId, id = 'a') => act(state, id, ACTIONS.SELL_BUILDING, { tileId })

const BROWN = [1, 3] // colour 0, housecost 50
const LBLUE = [6, 8, 9] // colour 1
const cost = BOARD[1].housecost

// player a owns the whole brown set and is about to act (phase ROLL)
function brownSet(rules) {
  const g = createGame(players, Math.random, rules)
  for (const id of BROWN) g.owners[id] = 'a'
  return g
}

describe('rule settings', () => {
  it('a new game gets the default rules', () => {
    expect(createGame(players).rules).toEqual(DEFAULT_RULES)
    expect(DEFAULT_RULES.liquidation).toBe('sell')
  })
  it('accepts valid overrides and keeps the other defaults', () => {
    const rules = createRules({ evenBuilding: false })
    expect(rules).toEqual({ ...DEFAULT_RULES, evenBuilding: false })
  })
  it('rejects unknown rules and values the engine does not support', () => {
    expect(() => createRules({ nope: true })).toThrow('INVALID_RULES')
    expect(() => createRules({ liquidation: 'mortgage' })).toThrow('INVALID_RULES')
    expect(RULE_OPTIONS.liquidation).toEqual(['sell'])
  })
  it('numeric rules accept any integer inside the range', () => {
    expect(createRules({ startingCash: 2750 }).startingCash).toBe(2750)
    expect(() => createRules({ startingCash: 499 })).toThrow('INVALID_RULES')
    expect(() => createRules({ startingCash: 10001 })).toThrow('INVALID_RULES')
    expect(() => createRules({ startingCash: 1500.5 })).toThrow('INVALID_RULES')
    expect(() => createRules({ startingCash: '2000' })).toThrow('INVALID_RULES')
  })
  it('players start with the chosen starting cash', () => {
    const g = createGame(players, Math.random, { startingCash: 3000 })
    expect(Object.values(g.players).map((p) => p.cash)).toEqual([3000, 3000])
  })
  it('createGame validates the rules', () => {
    expect(() => createGame(players, Math.random, { buildingSupply: 'huge' })).toThrow('INVALID_RULES')
  })
})

describe('building houses', () => {
  it('builds a house for the housecost', () => {
    const { state, events } = build(brownSet(), 1)
    expect(state.buildings[1]).toBe(1)
    expect(state.players.a.cash).toBe(1500 - cost)
    expect(events).toEqual([
      { type: 'BUILDING_BUILT', playerId: 'a', tileId: 1, level: 1, cost }
    ])
  })
  it('is allowed before and after rolling, not during debt or out of turn', () => {
    const g = brownSet()
    expect(() => build(g, 1)).not.toThrow()
    g.phase = 'ACTION'
    expect(() => build(g, 1)).not.toThrow()
    g.phase = 'DEBT'
    expect(() => build(g, 1)).toThrow('WRONG_PHASE')
    g.phase = 'ROLL'
    expect(() => build(g, 1, 'b')).toThrow('NOT_YOUR_TURN')
  })
  it('needs the full colour set', () => {
    const g = createGame(players)
    g.owners[1] = 'a'
    expect(() => build(g, 1)).toThrow('NEED_FULL_SET')
    g.owners[3] = 'b'
    expect(() => build(g, 1)).toThrow('NEED_FULL_SET')
  })
  it('only on your own properties, not on railroads / utilities / other tiles', () => {
    const g = brownSet()
    expect(() => build(g, 6)).toThrow('NOT_OWNER')
    g.owners[5] = 'a'
    expect(() => build(g, 5)).toThrow('NOT_BUILDABLE')
    g.owners[12] = 'a'
    expect(() => build(g, 12)).toThrow('NOT_BUILDABLE')
    expect(() => build(g, 2)).toThrow('NOT_PURCHASABLE_ASSET')
  })
  it('needs enough cash', () => {
    const g = brownSet()
    g.players.a.cash = cost - 1
    expect(() => build(g, 1)).toThrow('INSUFFICIENT_CASH')
  })
  it('must be built evenly across the set', () => {
    let g = build(brownSet(), 1).state
    expect(() => build(g, 1)).toThrow('BUILD_EVENLY')
    g = build(g, 3).state
    expect(() => build(g, 1)).not.toThrow()
  })
  it('even building can be switched off in the rules', () => {
    let g = build(brownSet({ evenBuilding: false }), 1).state
    g = build(g, 1).state
    expect(g.buildings[1]).toBe(2)
  })
  it('the 5th level is a hotel and nothing can be built on a hotel', () => {
    const g = brownSet({ evenBuilding: false })
    g.buildings = { 1: 4 }
    const hotel = build(g, 1).state
    expect(hotel.buildings[1]).toBe(5)
    expect(() => build(hotel, 1)).toThrow('MAX_BUILDINGS')
  })
})

describe('bank supply', () => {
  it('stops at 32 houses and 12 hotels in the classic supply', () => {
    const g = brownSet({ evenBuilding: false })
    // 32 houses already on other colour sets
    g.buildings = { 6: 4, 8: 4, 9: 4, 11: 4, 13: 4, 14: 4, 16: 4, 18: 4 }
    expect(() => build(g, 1)).toThrow('NO_HOUSES_LEFT')

    const hotels = brownSet({ evenBuilding: false })
    hotels.buildings = { 1: 4, 6: 5, 8: 5, 9: 5, 11: 5, 13: 5, 14: 5, 16: 5, 18: 5, 19: 5, 21: 5, 23: 5, 24: 5 } // 12 hotels
    expect(() => build(hotels, 1)).toThrow('NO_HOTELS_LEFT')
  })
  it('building a hotel gives the 4 houses back to the bank', () => {
    const g = brownSet({ evenBuilding: false })
    g.buildings = { 1: 4, 6: 4, 8: 4, 9: 4, 11: 4, 13: 4, 14: 4, 16: 4 } // 32 houses
    expect(() => build(g, 3)).toThrow('NO_HOUSES_LEFT')
    const withHotel = build(g, 1).state // 4 houses -> hotel frees 4
    expect(() => build(withHotel, 3)).not.toThrow()
  })
  it('"unlimited" supply has no shortage', () => {
    const g = brownSet({ evenBuilding: false, buildingSupply: 'unlimited' })
    g.buildings = { 6: 4, 8: 4, 9: 4, 11: 4, 13: 4, 14: 4, 16: 4, 18: 4 }
    expect(() => build(g, 1)).not.toThrow()
  })
})

describe('rent with buildings', () => {
  // player b lands on tile 1 (from 39 with 1 + 1)
  const landOnMediterranean = (g) => {
    g.turn = 1
    g.players.b.pos = 39
    return act(g, 'b', ACTIONS.ROLL_DICE, undefined, dice(1, 1)).state
  }
  it.each([
    [0, 4], // full set, no buildings: base rent doubled
    [1, 10],
    [2, 30],
    [3, 90],
    [4, 160],
    [5, 250]
  ])('with %i buildings the rent is %i', (level, rent) => {
    const g = brownSet()
    if (level) g.buildings = { 1: level }
    const state = landOnMediterranean(g)
    expect(state.players.a.cash).toBe(1500 + rent)
    expect(state.players.b.cash).toBe(1500 + 200 - rent) // +200 for passing GO
  })
})

describe('selling buildings', () => {
  it('refunds half of the housecost', () => {
    const g = brownSet()
    g.buildings = { 1: 1 }
    const { state, events } = sellBuilding(g, 1)
    expect(state.buildings[1]).toBeUndefined()
    expect(state.players.a.cash).toBe(1500 + cost / 2)
    expect(events[0]).toMatchObject({ type: 'BUILDING_SOLD', tileId: 1, level: 0, amount: cost / 2 })
  })
  it('a hotel turns back into 4 houses', () => {
    const g = brownSet({ evenBuilding: false })
    g.buildings = { 1: 5 }
    expect(sellBuilding(g, 1).state.buildings[1]).toBe(4)
  })
  it('must be sold evenly and only where there is something to sell', () => {
    const g = brownSet()
    g.buildings = { 1: 1, 3: 2 }
    expect(() => sellBuilding(g, 1)).toThrow('SELL_EVENLY')
    expect(() => sellBuilding(createGame(players), 1)).toThrow('NOT_OWNER')
    expect(() => sellBuilding(brownSet(), 1)).toThrow('NO_BUILDINGS')
  })
  it('a hotel cannot be sold when the bank has no houses for it', () => {
    const g = brownSet({ evenBuilding: false })
    g.buildings = { 1: 5, 6: 4, 8: 4, 9: 4, 11: 4, 13: 4, 14: 4, 16: 4, 18: 1 } // 29 houses
    expect(() => sellBuilding(g, 1)).toThrow('NOT_ENOUGH_HOUSES')
  })
  it('works during debt and pays the debt off', () => {
    const g = brownSet()
    g.buildings = { 1: 1 }
    g.phase = 'DEBT'
    g.players.a.cash = 0
    g.debt = { playerId: 'a', amount: cost / 2, creditorId: 'b', resume: null }
    const { state } = sellBuilding(g, 1)
    expect(state.phase).toBe('ACTION')
    expect(state.debt).toBeNull()
    expect(state.players.b.cash).toBe(1500 + cost / 2)
  })
})

describe('selling and bankruptcy with buildings', () => {
  it('a property cannot be sold while the colour set has buildings', () => {
    const g = brownSet()
    g.phase = 'ACTION'
    g.buildings = { 3: 1 }
    expect(() => act(g, 'a', ACTIONS.SELL_ASSET, { tileId: 1 })).toThrow('HAS_BUILDINGS')
    const cleared = sellBuilding(g, 3).state
    expect(() => act(cleared, 'a', ACTIONS.SELL_ASSET, { tileId: 1 })).not.toThrow()
  })
  it('bankruptcy removes the buildings and hands the properties over', () => {
    const g = createGame([...players, { id: 'c', name: 'C', color: 'green' }])
    for (const id of BROWN) g.owners[id] = 'a'
    g.buildings = { 1: 2, 3: 3 }
    g.phase = 'DEBT'
    g.debt = { playerId: 'a', amount: 999, creditorId: 'b', resume: null }
    const { state } = act(g, 'a', ACTIONS.DECLARE_BANKRUPTCY)
    expect(state.owners[1]).toBe('b')
    expect(state.owners[3]).toBe('b')
    expect(state.buildings).toEqual({})
  })
})

describe('repairs cards with real buildings', () => {
  it('charge per house and per hotel', () => {
    const g = brownSet({ evenBuilding: false })
    g.owners[6] = 'a'
    g.buildings = { 1: 2, 3: 5, 6: 1 } // 3 houses + 1 hotel
    g.secret.decks.chance.unshift('chance.repairs')
    const { state } = act(g, 'a', ACTIONS.ROLL_DICE, undefined, dice(3, 4)) // -> chance 7
    expect(state.players.a.cash).toBe(1500 - (3 * 25 + 100))
  })
})

describe('public state', () => {
  it('tells the client what is allowed and exposes building levels', () => {
    const g = brownSet()
    g.buildings = { 1: 1 }
    const a = toPublicState(g, 'a')
    const tile1 = a.assets.find((x) => x.id === 1)
    const tile3 = a.assets.find((x) => x.id === 3)
    expect(tile1).toMatchObject({ buildings: 1, housecost: cost, canBuild: false, canSellBuilding: true, canSell: false })
    expect(tile3).toMatchObject({ buildings: 0, canBuild: true, canSellBuilding: false, canSell: false })
    expect(a.rules).toEqual(DEFAULT_RULES)
    // another player is never offered anything on a's properties
    const b = toPublicState(g, 'b')
    expect(b.assets.find((x) => x.id === 3)).toMatchObject({ canBuild: false, canSellBuilding: false })
  })
  it('does not offer to build outside your turn or during debt', () => {
    const g = brownSet()
    g.phase = 'DEBT'
    expect(toPublicState(g, 'a').assets.find((x) => x.id === 1).canBuild).toBe(false)
  })
})
