import { describe, it, expect } from 'vitest'
import { ACTIONS, locales, interpolate } from '@monopoly/shared'
import { createGame, applyAction } from './index.js'
import { DECKS, CARDS_BY_ID } from './cards/deck.js'

const players = [
  { id: 'a', name: 'A', color: 'red' },
  { id: 'b', name: 'B', color: 'blue' }
]
const three = [...players, { id: 'c', name: 'C', color: 'green' }]

const dice = (...values) => {
  const queue = values.map((v) => (v - 1) / 6 + 0.01)
  return () => queue.shift()
}
const act = (state, id, type, payload, rng) => applyAction(state, id, { type, payload }, rng)
const roll = (state, id, ...values) => act(state, id, ACTIONS.ROLL_DICE, undefined, dice(...values))

// game where `playerPos` + roll lands on a card tile and the top card of the deck is `cardId`
function setup(cardId, { pos, rolls, deck, ps = players } = {}) {
  const g = createGame(ps)
  const name = cardId.split('.')[0]
  g.secret.decks[name] = [cardId, ...g.secret.decks[name].filter((id) => id !== cardId)]
  g.players.a.pos = pos
  return roll(g, 'a', ...rolls) // rolls sum to (tile - pos)
}
// chance tile 7 from 0 (3+4); chest tile 2 from 0 (1+1); chance 36 from 33 (1+2)
const onChance = (cardId, ps) => setup(cardId, { pos: 0, rolls: [3, 4], ps })
const onChest = (cardId, ps) => setup(cardId, { pos: 0, rolls: [1, 1], ps })

describe('card data', () => {
  it('has 16 cards in each deck with unique ids and texts in every language', () => {
    expect(DECKS.chance).toHaveLength(16)
    expect(DECKS.chest).toHaveLength(16)
    for (const id of Object.keys(CARDS_BY_ID)) {
      for (const lang of Object.keys(locales)) expect(locales[lang].cards[id]).toBeTruthy()
    }
  })
  it('renders placeholders in card texts', () => {
    expect(interpolate(locales.ru.cards['chest.bank_error'], { amount: 200 })).toBe(
      'Банковская ошибка в вашу пользу. Получите $200.'
    )
  })
})

describe('decks', () => {
  it('are created shuffled and are not exposed in the same order twice', () => {
    const g = createGame(players)
    expect([...g.secret.decks.chance].sort()).toEqual(DECKS.chance.map((c) => c.id).sort())
    expect(g.secret.decks.chest).toHaveLength(16)
  })
  it('are shuffled with the injected rng (deterministic)', () => {
    const a = createGame(players, () => 0.3).secret.decks
    const b = createGame(players, () => 0.3).secret.decks
    expect(a).toEqual(b)
  })
  it('a drawn card goes to the bottom of its deck', () => {
    const { state, events } = onChance('chance.dividend')
    expect(state.secret.decks.chance.at(-1)).toBe('chance.dividend')
    expect(state.secret.decks.chance).toHaveLength(16)
    const drawn = events.find((e) => e.type === 'CARD_DRAWN')
    expect(drawn).toMatchObject({
      playerId: 'a',
      deck: 'chance',
      cardId: 'chance.dividend',
      params: { amount: 50, salary: 200 }
    })
    expect(drawn).not.toHaveProperty('text') // the server never sends text
  })
  it('lazily creates decks for games saved before cards existed', () => {
    const g = createGame(players)
    g.secret = { chanceDeck: [] }
    const { state } = roll(g, 'a', 3, 4)
    expect(state.secret.decks.chance).toHaveLength(16)
  })
})

describe('card effects', () => {
  it('gain / pay money', () => {
    expect(onChance('chance.dividend').state.players.a.cash).toBe(1550)
    expect(onChest('chest.doctor_fee').state.players.a.cash).toBe(1450)
  })
  it('pay without enough cash starts a debt', () => {
    const g = createGame(players)
    g.secret.decks.chest.unshift('chest.hospital_fees')
    g.players.a.cash = 30
    const { state } = roll(g, 'a', 1, 1)
    expect(state.phase).toBe('DEBT')
    expect(state.debt).toMatchObject({ playerId: 'a', amount: 100 })
  })
  it('moveTo passes GO and collects the salary', () => {
    const g = createGame(players)
    g.secret.decks.chance.unshift('chance.advance_illinois')
    g.players.a.pos = 33
    const { state } = roll(g, 'a', 1, 2) // -> 36 (chance)
    expect(state.players.a.pos).toBe(24)
    expect(state.players.a.cash).toBe(1700)
  })
  it('moveTo does not pay the salary when it does not pass GO', () => {
    const { state } = onChance('chance.advance_st_charles') // 7 -> 11
    expect(state.players.a.pos).toBe(11)
    expect(state.players.a.cash).toBe(1500)
  })
  it('advance to GO pays the salary', () => {
    const { state } = onChance('chance.advance_to_go')
    expect(state.players.a.pos).toBe(0)
    expect(state.players.a.cash).toBe(1700)
  })
  it('the player can buy the property the card sent them to', () => {
    const { state } = onChance('chance.advance_st_charles')
    expect(state.phase).toBe('ACTION')
    const bought = act(state, 'a', ACTIONS.BUY_ASSET, { tileId: 11 }).state
    expect(bought.owners[11]).toBe('a')
  })
  it('moveBack triggers the tile it lands on and never pays the salary', () => {
    const { state, events } = onChance('chance.go_back_3') // 7 -> 4 income tax
    expect(state.players.a.pos).toBe(4)
    expect(state.players.a.cash).toBe(1300)
    expect(events.some((e) => e.type === 'TAX_CHARGED')).toBe(true)
  })
  it('moveBack can land on a Community Chest and draw again', () => {
    const g = createGame(players)
    g.secret.decks.chance.unshift('chance.go_back_3')
    g.secret.decks.chest.unshift('chest.bank_error')
    g.players.a.pos = 33
    const { state, events } = roll(g, 'a', 1, 2) // chance 36 -> back to chest 33
    expect(events.filter((e) => e.type === 'CARD_DRAWN').map((e) => e.deck)).toEqual(['chance', 'chest'])
    expect(state.players.a.cash).toBe(1700)
  })
  it('go to jail card', () => {
    const { state } = onChest('chest.go_to_jail')
    expect(state.players.a.pos).toBe(10)
    expect(state.players.a.jail).not.toBeNull()
    expect(state.players.a.cash).toBe(1500)
    expect(state.extraRoll).toBe(false)
  })
  it('repairs cost nothing while there are no buildings', () => {
    expect(onChance('chance.repairs').state.players.a.cash).toBe(1500)
  })
})

describe('nearest railroad / utility', () => {
  it('unowned railroad: goes there and may buy it', () => {
    const { state } = onChance('chance.nearest_railroad_1') // 7 -> 15
    expect(state.players.a.pos).toBe(15)
    expect(state.phase).toBe('ACTION')
    expect(act(state, 'a', ACTIONS.BUY_ASSET, { tileId: 15 }).state.owners[15]).toBe('a')
  })
  it('owned railroad: pays DOUBLE rent', () => {
    const g = createGame(players)
    g.secret.decks.chance.unshift('chance.nearest_railroad_1')
    g.owners[15] = 'b'
    g.owners[5] = 'b' // b owns 2 railroads -> normal rent 50, doubled 100
    const { state } = roll(g, 'a', 3, 4)
    expect(state.players.a.cash).toBe(1400)
    expect(state.players.b.cash).toBe(1600)
  })
  it('railroad after the last one wraps around the board and pays the salary', () => {
    const g = createGame(players)
    g.secret.decks.chance.unshift('chance.nearest_railroad_1')
    g.players.a.pos = 33
    const { state } = roll(g, 'a', 1, 2) // chance 36 -> next railroad is 5
    expect(state.players.a.pos).toBe(5)
    expect(state.players.a.cash).toBe(1700)
  })
  it('owned utility: rolls the dice again and pays 10x', () => {
    const g = createGame(players)
    g.secret.decks.chance.unshift('chance.nearest_utility')
    g.owners[12] = 'b'
    const { state } = applyAction(g, 'a', { type: ACTIONS.ROLL_DICE }, dice(3, 4, 2, 3))
    expect(state.players.a.pos).toBe(12)
    expect(state.players.a.cash).toBe(1450) // 10 * (2 + 3)
    expect(state.players.b.cash).toBe(1550)
  })
})

describe('Get Out of Jail Free', () => {
  it('is kept by the player and leaves the deck', () => {
    const { state } = onChance('chance.jail_free')
    expect(state.players.a.jailCards).toBe(1)
    expect(state.secret.decks.chance).not.toContain('chance.jail_free')
    expect(state.secret.decks.chance).toHaveLength(15)
  })
  it('goes back to the bottom of ITS deck when used', () => {
    const { state } = onChance('chance.jail_free')
    state.players.a.jail = { turns: 0 }
    state.phase = 'ROLL'
    state.turn = 0
    const used = act(state, 'a', ACTIONS.USE_JAIL_CARD).state
    expect(used.players.a.jailCards).toBe(0)
    expect(used.secret.decks.chance.at(-1)).toBe('chance.jail_free')
    expect(used.secret.decks.chance).toHaveLength(16)
  })
  it('keeps working for jail cards that were set up without a source deck', () => {
    const g = createGame(players)
    g.players.a.jail = { turns: 0 }
    g.players.a.jailCards = 1
    expect(act(g, 'a', ACTIONS.USE_JAIL_CARD).state.players.a.jailCards).toBe(0)
  })
})

describe('cards that involve other players', () => {
  it('chairman: pays every other player', () => {
    const { state } = onChance('chance.chairman', three)
    expect(state.players.a.cash).toBe(1400)
    expect(state.players.b.cash).toBe(1550)
    expect(state.players.c.cash).toBe(1550)
  })
  it('chairman: not enough cash -> debt stays until enough is raised', () => {
    const g = createGame(three)
    g.secret.decks.chance.unshift('chance.chairman')
    g.players.a.cash = 60
    g.owners[1] = 'a' // sells for 30
    g.owners[3] = 'a' // sells for 30
    const rolled = roll(g, 'a', 3, 4).state
    expect(rolled.phase).toBe('DEBT')
    expect(rolled.debt).toMatchObject({ amount: 100, creditorId: null })
    const partial = act(rolled, 'a', ACTIONS.SELL_ASSET, { tileId: 1 }).state // 90 < 100
    expect(partial.phase).toBe('DEBT')
    const settled = act(partial, 'a', ACTIONS.SELL_ASSET, { tileId: 3 }).state // 120 >= 100
    expect(settled.phase).toBe('ACTION')
    expect(settled.players.a.cash).toBe(20)
  })
  it('chairman debt is distributed to all creditors once settled', () => {
    const g = createGame(three)
    g.secret.decks.chance.unshift('chance.chairman')
    g.players.a.cash = 80
    g.owners[1] = 'a' // 60 -> sells for 30 => 110 >= 100
    const rolled = roll(g, 'a', 3, 4).state
    const settled = act(rolled, 'a', ACTIONS.SELL_ASSET, { tileId: 1 }).state
    expect(settled.phase).toBe('ACTION')
    expect(settled.debt).toBeNull()
    expect(settled.players.a.cash).toBe(10)
    expect(settled.players.b.cash).toBe(1550)
    expect(settled.players.c.cash).toBe(1550)
  })
  it('birthday: collects from every other player', () => {
    const { state } = onChest('chest.birthday', three)
    expect(state.players.a.cash).toBe(1520)
    expect(state.players.b.cash).toBe(1490)
    expect(state.players.c.cash).toBe(1490)
  })
  it('birthday: a player who cannot afford it pays what they have', () => {
    const g = createGame(players)
    g.secret.decks.chest.unshift('chest.birthday')
    g.players.b.cash = 4
    const { state } = roll(g, 'a', 1, 1)
    expect(state.players.b.cash).toBe(0)
    expect(state.players.a.cash).toBe(1504)
  })
})
