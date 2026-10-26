import { describe, expect, it } from 'vitest'
import { createGame } from './engine/index.js'
import { toPublicState } from './game.serializer.js'

const players = [
  { id: 'a', name: 'A', color: 'red' },
  { id: 'b', name: 'B', color: 'blue' }
]

describe('game serializer', () => {
  it('publishes asset ownership and player status without internal state', () => {
    const state = createGame(players)
    state.owners[5] = 'a'
    state.owners[12] = 'a'
    state.players.b.jail = { turns: 1 }

    const publicState = toPublicState(state, 'a')

    expect(publicState.assets.find((x) => x.id === 5)).toMatchObject({
      type: 'plane',
      name: 'Reading Railroad',
      price: 200,
      ownerId: 'a'
    })
    expect(publicState.assets.find((x) => x.id === 12).ownerId).toBe('a')
    expect(publicState.assets.find((x) => x.id === 8).ownerId).toBeNull()
    expect(publicState.players.b.inJail).toBe(true)
    expect(publicState).not.toHaveProperty('secret')
    expect(publicState).not.toHaveProperty('owners')
  })
})
