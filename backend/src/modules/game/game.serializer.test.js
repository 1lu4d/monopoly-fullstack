import { describe, expect, it } from 'vitest';
import { createGame } from './engine/index.js';
import { toPublicState } from './game.serializer.js';

const players = [{ id: 'a', name: 'A', color: 'red' }, { id: 'b', name: 'B', color: 'blue' }];

describe('game serializer', () => {
  it('publishes asset names, prices, and ownership without exposing internal state', () => {
    const state = createGame(players);
    state.players.a.props.push(5, 12);

    const publicState = toPublicState(state, 'a');

    expect(publicState.assets.find((asset) => asset.id === 5)).toMatchObject({
      type: 'plane',
      name: 'Reading Railroad',
      price: 200,
      ownerId: 'a',
    });
    expect(publicState.assets.find((asset) => asset.id === 12)).toMatchObject({
      type: 'company',
      name: 'Electric Company',
      price: 150,
      ownerId: 'a',
    });
    expect(publicState.assets.find((asset) => asset.id === 8).ownerId).toBeNull();
    expect(publicState).not.toHaveProperty('secret');
  });
});
