import { describe, it, expect } from 'vitest';
import { BOARD, BOARD_SIZE, isPurchasableAsset } from './board.js';
import { createGame, applyAction } from './index.js';
import { ACTIONS } from '@monopoly/shared';

const players = [{ id: 'a', name: 'A', color: 'red' }, { id: 'b', name: 'B', color: 'blue' }];

describe('engine', () => {
  it('loads all board tiles from the JSON data file', () => {
    expect(BOARD_SIZE).toBe(40);
    expect(BOARD.map((tile) => tile.id)).toEqual(Array.from({ length: 40 }, (_, id) => id));
    expect(BOARD[1]).toMatchObject({ type: 'property', name: 'Mediterranean Avenue' });
    expect(BOARD.filter(isPurchasableAsset).every((tile) => tile.name && tile.price > 0)).toBe(true);
    expect(BOARD[5]).toMatchObject({ type: 'plane', price: 200 });
    expect(BOARD[12]).toMatchObject({ type: 'company', name: 'Electric Company', price: 150 });
    expect(BOARD[28]).toMatchObject({ type: 'company', name: 'Water Works', price: 150 });
  });
  it('moves the current player by the dice sum', () => {
    const s = applyAction(createGame(players), 'a', { type: 'ROLL_DICE' }, () => 0.5); // 4 + 4
    expect(s.players.a.pos).toBe(8);
  });
  it('rejects actions out of turn', () => {
    expect(() => applyAction(createGame(players), 'b', { type: 'ROLL_DICE' })).toThrow('NOT_YOUR_TURN');
  });

  it('buys an unowned asset landed on during the action phase', () => {
    const rolled = applyAction(createGame(players), 'a', { type: ACTIONS.ROLL_DICE }, () => 0.5);
    const state = applyAction(rolled, 'a', { type: ACTIONS.BUY_ASSET, payload: { tileId: 8 } });

    expect(state.players.a.cash).toBe(1400);
    expect(state.players.a.props).toContain(8);
  });

  it.each([5, 12, 28])('buys railroad or company tile %i using its board price', (tileId) => {
    const initial = createGame(players);
    initial.phase = 'ACTION';
    initial.players.a.pos = tileId;
    const state = applyAction(initial, 'a', {
      type: ACTIONS.BUY_ASSET,
      payload: { tileId },
    });

    expect(state.players.a.cash).toBe(1500 - BOARD[tileId].price);
    expect(state.players.a.props).toContain(tileId);
  });

  it('sells an owned asset to the bank for half its price', () => {
    const initial = createGame(players);
    initial.phase = 'ACTION';
    initial.players.a.props.push(8);
    const state = applyAction(initial, 'a', {
      type: ACTIONS.SELL_ASSET,
      payload: { tileId: 8 },
    });

    expect(state.players.a.cash).toBe(1550);
    expect(state.players.a.props).not.toContain(8);
  });

  it('rejects buying outside the action phase, on another tile, or without enough cash', () => {
    const initial = createGame(players);
    expect(() =>
      applyAction(initial, 'a', { type: ACTIONS.BUY_ASSET, payload: { tileId: 8 } }),
    ).toThrow('WRONG_PHASE');

    const rolled = applyAction(initial, 'a', { type: ACTIONS.ROLL_DICE }, () => 0.5);
    expect(() =>
      applyAction(rolled, 'a', { type: ACTIONS.BUY_ASSET, payload: { tileId: 9 } }),
    ).toThrow('NOT_LANDED_ON_ASSET');

    rolled.players.a.cash = 50;
    expect(() =>
      applyAction(rolled, 'a', { type: ACTIONS.BUY_ASSET, payload: { tileId: 8 } }),
    ).toThrow('INSUFFICIENT_CASH');
  });

  it('rejects buying an owned or non-purchasable tile and selling an asset not owned', () => {
    const initial = createGame(players);
    initial.phase = 'ACTION';
    initial.players.a.pos = 8;
    initial.players.b.props.push(8);
    expect(() =>
      applyAction(initial, 'a', { type: ACTIONS.BUY_ASSET, payload: { tileId: 8 } }),
    ).toThrow('ASSET_OWNED');
    expect(() =>
      applyAction(initial, 'a', { type: ACTIONS.BUY_ASSET, payload: { tileId: 2 } }),
    ).toThrow('NOT_PURCHASABLE_ASSET');
    expect(() =>
      applyAction(initial, 'a', { type: ACTIONS.SELL_ASSET, payload: { tileId: 8 } }),
    ).toThrow('NOT_OWNER');
    initial.phase = 'ROLL';
    expect(() =>
      applyAction(initial, 'a', { type: ACTIONS.SELL_ASSET, payload: { tileId: 8 } }),
    ).toThrow('WRONG_PHASE');
  });
});
