import { describe, it, expect } from 'vitest'
import { ACTIONS } from '@monopoly/shared'
import { BOARD, BOARD_SIZE, isPurchasableAsset } from './board.js'
import { createGame, applyAction } from './index.js'

const players = [
  { id: 'a', name: 'A', color: 'red' },
  { id: 'b', name: 'B', color: 'blue' }
]
const three = [...players, { id: 'c', name: 'C', color: 'green' }]

// rng that makes the dice come out as the given values, in order
const dice = (...values) => {
  const queue = values.map((v) => (v - 1) / 6 + 0.01)
  return () => queue.shift()
}
const act = (state, id, type, payload, rng) =>
  applyAction(state, id, { type, payload }, rng)
const roll = (state, id, ...values) =>
  act(state, id, ACTIONS.ROLL_DICE, undefined, dice(...values))
const asset = (tileId) => ({ tileId })

describe('board', () => {
  it('loads all 40 tiles from board.json', () => {
    expect(BOARD_SIZE).toBe(40)
    expect(BOARD.map((t) => t.id)).toEqual(Array.from({ length: 40 }, (_, i) => i))
    expect(BOARD.filter(isPurchasableAsset).every((t) => t.name && t.price > 0)).toBe(true)
  })
})

describe('movement and turns', () => {
  it('moves the current player by the dice sum', () => {
    const { state } = act(createGame(players), 'a', ACTIONS.ROLL_DICE, undefined, () => 0.5) // 4 + 4
    expect(state.players.a.pos).toBe(8)
    expect(state.phase).toBe('ACTION')
  })
  it('rejects actions out of turn', () => {
    expect(() => roll(createGame(players), 'b', 1, 2)).toThrow('NOT_YOUR_TURN')
  })
  it('pays the salary when passing GO', () => {
    const g = createGame(players)
    g.players.a.pos = 38
    expect(roll(g, 'a', 1, 2).state.players.a.cash).toBe(1700)
  })
  it('lets the player roll again after doubles', () => {
    // auctions off: ending the turn on an unowned tile would otherwise open one (see auction.test.js)
    const rolled = roll(createGame(players, Math.random, { auction: 'off' }), 'a', 3, 3).state
    expect(rolled.extraRoll).toBe(true)
    const next = act(rolled, 'a', ACTIONS.END_TURN).state
    expect(next.order[next.turn]).toBe('a')
    expect(next.phase).toBe('ROLL')
  })
  it('passes the turn after a normal roll', () => {
    const rolled = roll(createGame(players, Math.random, { auction: 'off' }), 'a', 1, 2).state
    const next = act(rolled, 'a', ACTIONS.END_TURN).state
    expect(next.order[next.turn]).toBe('b')
  })
  it('skips bankrupt players', () => {
    const g = createGame(three)
    g.players.a.bankrupt = true
    g.turn = 2
    g.phase = 'ACTION'
    const next = act(g, 'c', ACTIONS.END_TURN).state
    expect(next.order[next.turn]).toBe('b')
  })
})

describe('assets', () => {
  it('buys and sells assets', () => {
    const rolled = roll(createGame(players), 'a', 4, 4).state
    const bought = act(rolled, 'a', ACTIONS.BUY_ASSET, asset(8)).state
    expect(bought.players.a.cash).toBe(1400)
    expect(bought.owners[8]).toBe('a')
    const sold = act(bought, 'a', ACTIONS.SELL_ASSET, asset(8)).state
    expect(sold.players.a.cash).toBe(1450)
    expect(sold.owners[8]).toBeUndefined()
  })
  it('allows only one purchase per roll (no buy -> sell -> buy loop)', () => {
    const rolled = roll(createGame(players), 'a', 4, 4).state
    const bought = act(rolled, 'a', ACTIONS.BUY_ASSET, asset(8)).state
    expect(bought.hasBought).toBe(true)
    const sold = act(bought, 'a', ACTIONS.SELL_ASSET, asset(8)).state
    expect(() => act(sold, 'a', ACTIONS.BUY_ASSET, asset(8))).toThrow('ALREADY_BOUGHT')
    expect(sold.owners[8]).toBeUndefined()
  })
  it('allows a new purchase after the next roll (doubles / next turn)', () => {
    const rolled = roll(createGame(players), 'a', 4, 4).state // doubles -> extra roll
    const bought = act(rolled, 'a', ACTIONS.BUY_ASSET, asset(8)).state
    const again = act(bought, 'a', ACTIONS.END_TURN).state
    const second = roll(again, 'a', 1, 2).state // lands on tile 11
    expect(second.hasBought).toBe(false)
  })
  it.each([5, 12, 28])('buys railroad/company tile %i at its price', (tileId) => {
    const g = createGame(players)
    g.phase = 'ACTION'
    g.players.a.pos = tileId
    const { state } = act(g, 'a', ACTIONS.BUY_ASSET, asset(tileId))
    expect(state.players.a.cash).toBe(1500 - BOARD[tileId].price)
  })
  it('validates buy/sell preconditions', () => {
    const g = createGame(players)
    expect(() => act(g, 'a', ACTIONS.BUY_ASSET, asset(8))).toThrow('WRONG_PHASE')
    g.phase = 'ACTION'
    g.players.a.pos = 8
    expect(() => act(g, 'a', ACTIONS.BUY_ASSET, asset(9))).toThrow('NOT_LANDED_ON_ASSET')
    expect(() => act(g, 'a', ACTIONS.BUY_ASSET, asset(2))).toThrow('NOT_PURCHASABLE_ASSET')
    expect(() => act(g, 'a', ACTIONS.SELL_ASSET, asset(8))).toThrow('NOT_OWNER')
    g.owners[8] = 'b'
    expect(() => act(g, 'a', ACTIONS.BUY_ASSET, asset(8))).toThrow('ASSET_OWNED')
    g.owners[8] = undefined
    g.players.a.cash = 50
    expect(() => act(g, 'a', ACTIONS.BUY_ASSET, asset(8))).toThrow('INSUFFICIENT_CASH')
  })
})

describe('rent and taxes', () => {
  it('charges rent to the owner and emits an event', () => {
    const g = createGame(players)
    g.owners[6] = 'b'
    const { state, events } = roll(g, 'a', 2, 4)
    expect(state.players.a.cash).toBe(1494)
    expect(state.players.b.cash).toBe(1506)
    expect(events).toContainEqual({
      type: 'RENT_CHARGED', from: 'a', to: 'b', tileId: 6, amount: 6
    })
  })
  it('doubles the base rent on a full color set', () => {
    const g = createGame(players)
    Object.assign(g.owners, { 6: 'b', 8: 'b', 9: 'b' })
    expect(roll(g, 'a', 3, 5).state.players.a.cash).toBe(1488)
  })
  it('charges railroad rent by number owned', () => {
    const g = createGame(players)
    Object.assign(g.owners, { 5: 'b', 15: 'b' })
    expect(roll(g, 'a', 2, 3).state.players.a.cash).toBe(1450)
  })
  it('charges company rent as a dice multiple', () => {
    const g = createGame(players)
    g.players.a.pos = 2
    g.owners[12] = 'b'
    expect(roll(g, 'a', 4, 6).state.players.a.cash).toBe(1460) // 4 x 10
    g.owners[28] = 'b'
    expect(roll(g, 'a', 4, 6).state.players.a.cash).toBe(1400) // 10 x 10
  })
  it('charges income and luxury tax', () => {
    expect(roll(createGame(players), 'a', 1, 3).state.players.a.cash).toBe(1300)
    const g = createGame(players)
    g.players.a.pos = 34
    expect(roll(g, 'a', 1, 3).state.players.a.cash).toBe(1400)
  })
  it('does not charge the owner for their own asset', () => {
    const g = createGame(players)
    g.owners[6] = 'a'
    expect(roll(g, 'a', 2, 4).state.players.a.cash).toBe(1500)
  })
})

describe('jail', () => {
  it('sends the player to jail from the Go To Jail tile', () => {
    const g = createGame(players)
    g.players.a.pos = 24
    const { state } = roll(g, 'a', 2, 4)
    expect(state.players.a.pos).toBe(10)
    expect(state.players.a.jail).toEqual({ turns: 0 })
    expect(state.extraRoll).toBe(false)
  })
  it('sends the player to jail after three doubles', () => {
    const g = createGame(players)
    g.doubles = 2
    const { state } = roll(g, 'a', 2, 2)
    expect(state.players.a.jail).not.toBeNull()
    expect(state.extraRoll).toBe(false)
  })
  it('stays in jail on a failed roll, leaves on doubles', () => {
    const g = createGame(players)
    g.players.a.pos = 10
    g.players.a.jail = { turns: 0 }
    const stayed = roll(g, 'a', 1, 2).state
    expect(stayed.players.a.jail).toEqual({ turns: 1 })
    expect(stayed.players.a.pos).toBe(10)
    const left = roll(g, 'a', 2, 2).state
    expect(left.players.a.jail).toBeNull()
    expect(left.players.a.pos).toBe(14)
    expect(left.extraRoll).toBe(false)
  })
  it('pays the fine and moves after the third failed roll', () => {
    const g = createGame(players)
    g.players.a.pos = 10
    g.players.a.jail = { turns: 2 }
    const { state } = roll(g, 'a', 1, 2)
    expect(state.players.a.jail).toBeNull()
    expect(state.players.a.cash).toBe(1450)
    expect(state.players.a.pos).toBe(13)
  })
  it('after paying the fine the player rolls as usual, doubles included', () => {
    const g = createGame(players)
    g.players.a.jail = { turns: 0 }
    const paid = act(g, 'a', ACTIONS.PAY_JAIL_FINE).state
    const { state } = roll(paid, 'a', 3, 3)
    expect(state.players.a.pos).toBe(6)
    expect(state.extraRoll).toBe(true)
  })
  it('cannot pay the fine after rolling for doubles in the same turn', () => {
    const g = createGame(players)
    g.players.a.pos = 10
    g.players.a.jail = { turns: 0 }
    const failed = roll(g, 'a', 1, 2).state
    expect(() => act(failed, 'a', ACTIONS.PAY_JAIL_FINE)).toThrow('WRONG_PHASE')
    expect(() => act(failed, 'a', ACTIONS.USE_JAIL_CARD)).toThrow('WRONG_PHASE')
  })
  it('rejects the fine for players who are not in jail or cannot afford it', () => {
    const g = createGame(players)
    expect(() => act(g, 'a', ACTIONS.PAY_JAIL_FINE)).toThrow('NOT_IN_JAIL')
    g.players.a.jail = { turns: 0 }
    g.players.a.cash = 49
    expect(() => act(g, 'a', ACTIONS.PAY_JAIL_FINE)).toThrow('INSUFFICIENT_CASH')
  })
  it('moves after the third failed roll once an unpayable fine is settled', () => {
    const g = createGame(players)
    Object.assign(g.players.a, { pos: 10, cash: 10, jail: { turns: 2 } })
    g.owners[5] = 'a'
    const debt = roll(g, 'a', 1, 2).state
    expect(debt.phase).toBe('DEBT')
    expect(debt.players.a.pos).toBe(10)
    const { state } = act(debt, 'a', ACTIONS.SELL_ASSET, asset(5)) // +100
    expect(state.players.a.cash).toBe(60)
    expect(state.players.a.pos).toBe(13)
    expect(state.phase).toBe('ACTION')
  })
  it('can leave jail with a Get Out of Jail Free card, then rolls as usual', () => {
    const g = createGame(players)
    g.players.a.jail = { turns: 1 }
    expect(() => act(g, 'a', ACTIONS.USE_JAIL_CARD)).toThrow('NO_JAIL_CARD')
    g.players.a.jailCards = 1
    const used = act(g, 'a', ACTIONS.USE_JAIL_CARD).state
    expect(used.players.a.jail).toBeNull()
    expect(used.players.a.jailCards).toBe(0)
    expect(used.players.a.cash).toBe(1500)
    expect(used.phase).toBe('ROLL')
  })
  it('can pay the fine before rolling', () => {
    const g = createGame(players)
    g.players.a.jail = { turns: 0 }
    const { state } = act(g, 'a', ACTIONS.PAY_JAIL_FINE)
    expect(state.players.a.jail).toBeNull()
    expect(state.players.a.cash).toBe(1450)
    expect(state.phase).toBe('ROLL')
  })
})

describe('debt and bankruptcy', () => {
  const indebted = (list = players) => {
    const g = createGame(list)
    g.players.a.cash = 5
    g.owners[6] = 'b'
    g.owners[1] = 'a'
    return roll(g, 'a', 2, 4).state
  }
  it('enters DEBT when the player cannot pay', () => {
    const state = indebted()
    expect(state.phase).toBe('DEBT')
    expect(state.debt).toEqual({
      playerId: 'a',
      amount: 6,
      creditorId: 'b',
      resume: null
    })
    expect(() => act(state, 'a', ACTIONS.BUY_ASSET, asset(6))).toThrow('WRONG_PHASE')
    expect(() => act(state, 'a', ACTIONS.END_TURN)).toThrow('WRONG_PHASE')
  })
  it('settles the debt automatically after selling enough assets', () => {
    const { state } = act(indebted(), 'a', ACTIONS.SELL_ASSET, asset(1)) // +30
    expect(state.phase).toBe('ACTION')
    expect(state.debt).toBeNull()
    expect(state.players.a.cash).toBe(29)
    expect(state.players.b.cash).toBe(1506)
  })
  it('bankruptcy hands assets to the creditor and moves to the next player', () => {
    const { state } = act(indebted(three), 'a', ACTIONS.DECLARE_BANKRUPTCY)
    expect(state.players.a.bankrupt).toBe(true)
    expect(state.owners[1]).toBe('b')
    expect(state.order[state.turn]).toBe('b')
    expect(state.phase).toBe('ROLL')
  })
  it('ends the game when one player is left', () => {
    const { state, events } = act(indebted(), 'a', ACTIONS.DECLARE_BANKRUPTCY)
    expect(state.phase).toBe('GAME_OVER')
    expect(state.winnerId).toBe('b')
    expect(events).toContainEqual({ type: 'GAME_OVER', winnerId: 'b' })
    expect(() => act(state, 'b', ACTIONS.ROLL_DICE)).toThrow('GAME_OVER')
  })
})

describe('selling to the bank before rolling', () => {
  it('a player in jail can sell a property to raise the fine, then pay it', () => {
    const g = createGame(players)
    g.players.a.pos = 10
    g.players.a.jail = { turns: 0 }
    g.players.a.cash = 20
    g.owners[5] = 'a' // sells for 100
    expect(g.phase).toBe('ROLL')
    expect(() => act(g, 'a', ACTIONS.PAY_JAIL_FINE)).toThrow('INSUFFICIENT_CASH')
    const sold = act(g, 'a', ACTIONS.SELL_ASSET, asset(5)).state
    expect(sold.players.a.cash).toBe(120)
    const paid = act(sold, 'a', ACTIONS.PAY_JAIL_FINE).state
    expect(paid.players.a.jail).toBeNull()
    expect(paid.players.a.cash).toBe(70)
  })
  it('works before rolling for anyone, but still only on your own turn', () => {
    const g = createGame(players)
    g.owners[5] = 'a'
    expect(() => act(g, 'a', ACTIONS.SELL_ASSET, asset(5))).not.toThrow()
    expect(() => act(g, 'b', ACTIONS.SELL_ASSET, asset(5))).toThrow('NOT_YOUR_TURN')
  })
})
