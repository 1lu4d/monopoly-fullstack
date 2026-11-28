// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ACTIONS } from '@monopoly/shared'
import { useGameStore } from '../src/features/game/gameStore.js'
import { useAuthStore } from '../src/features/auth/authStore.js'
import { GameScreen } from '../src/features/game/GameScreen.jsx'
import { WaitingRoom } from '../src/features/game/WaitingRoom.jsx'
import { Money } from '../src/features/game/components/Money.jsx'
import { Dice } from '../src/features/game/components/Dice.jsx'
import { byColor } from '../src/lib/assets.js'
import { room, players, stateFor, stubMatchMedia, createGame, applyAction, toPublicState } from './helpers.jsx'

const noop = vi.fn()
function renderGame(game, { width = 1400, sendAction = vi.fn(async () => true), sendChat = vi.fn(async () => '') } = {}) {
  stubMatchMedia(width)
  useGameStore.setState({ room: room({ status: 'playing' }), game, connection: 'connected', events: [], messages: [] })
  const view = render(<MemoryRouter><GameScreen room={room({ status: 'playing' })} game={game} connection="connected" error="" pendingAction={null} sendAction={sendAction} sendChat={sendChat} /></MemoryRouter>)
  return { ...view, sendAction, sendChat }
}

beforeEach(() => { useGameStore.getState().reset(); useAuthStore.setState({ user: { id: 'a', name: 'Anna' } }) })
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('game screen layout', () => {
  it('renders a 40-tile board with the controls in its centre and ONE turn button', () => {
    const { container, sendAction } = renderGame(stateFor('a'))
    expect(container.querySelectorAll('.board-tile')).toHaveLength(40)
    const center = container.querySelector('.board-center')
    expect(within(center).getByRole('button', { name: 'Бросить кубики' })).toBeTruthy()
    expect(within(center).queryByRole('button', { name: 'Завершить ход' })).toBeNull()
    expect(screen.queryAllByRole('button', { name: 'Бросить кубики' })).toHaveLength(1) // not in the side menu any more
    fireEvent.click(within(center).getByRole('button', { name: 'Бросить кубики' }))
    expect(sendAction).toHaveBeenCalledWith(ACTIONS.ROLL_DICE)
  })
  it('shows "end turn" in the action phase and "roll again" after a double', () => {
    const g = createGame([{ id: 'a', name: 'Anna', color: 'red' }, { id: 'b', name: 'Bob', color: 'blue' }])
    g.phase = 'ACTION'
    g.players.a.pos = 7 // not an asset
    const plain = renderGame(toPublicState(g, 'a'))
    expect(plain.container.querySelector('.board-center').textContent).toContain('Завершить ход')
    cleanup()
    g.extraRoll = true
    const again = renderGame(toPublicState(g, 'a'))
    const center = again.container.querySelector('.board-center')
    expect(center.textContent).toContain('Бросить ещё раз')
    expect(center.textContent).not.toContain('Завершить ход')
  })
  it('"roll again" ends the turn and rolls in one click', async () => {
    const g = createGame([{ id: 'a', name: 'Anna', color: 'red' }, { id: 'b', name: 'Bob', color: 'blue' }])
    g.phase = 'ACTION'; g.extraRoll = true; g.players.a.pos = 7
    const sendAction = vi.fn(async (type) => {
      if (type === ACTIONS.END_TURN) useGameStore.setState({ game: { ...toPublicState(g, 'a'), phase: 'ROLL' } })
      return true
    })
    const { container } = renderGame(toPublicState(g, 'a'), { sendAction })
    await act(async () => { fireEvent.click(within(container.querySelector('.board-center')).getByRole('button', { name: 'Бросить ещё раз' })) })
    expect(sendAction.mock.calls.map((c) => c[0])).toEqual([ACTIONS.END_TURN, ACTIONS.ROLL_DICE])
  })
  it('"roll again" does not roll when ending the turn opened an auction', async () => {
    const g = createGame([{ id: 'a', name: 'Anna', color: 'red' }, { id: 'b', name: 'Bob', color: 'blue' }])
    g.phase = 'ACTION'; g.extraRoll = true; g.players.a.pos = 6
    const sendAction = vi.fn(async (type) => {
      if (type === ACTIONS.END_TURN) useGameStore.setState({ game: { ...toPublicState(g, 'a'), phase: 'AUCTION' } })
      return true
    })
    const { container } = renderGame(toPublicState(g, 'a'), { sendAction })
    await act(async () => { fireEvent.click(within(container.querySelector('.board-center')).getByRole('button', { name: 'Бросить ещё раз' })) })
    expect(sendAction.mock.calls.map((c) => c[0])).toEqual([ACTIONS.END_TURN])
  })
  it('on someone else\'s turn there is no turn button, only who is playing', () => {
    const { container } = renderGame(stateFor('b'))
    const center = container.querySelector('.board-center')
    expect(within(center).queryAllByRole('button')).toHaveLength(0)
    expect(center.textContent).toContain('Ходит Anna')
    expect(screen.queryByRole('button', { name: 'Завершить ход' })).toBeNull()
  })
  it('side menu order: players, trades, assets, events, rules (accordion)', () => {
    const { container } = renderGame(stateFor('a'))
    const titles = [...container.querySelectorAll('.game-sidebar > section h2, .game-sidebar > details summary')].map((n) => n.textContent)
    expect(titles).toEqual(['Игроки', 'Обмен', 'Ваши активы', 'События', 'Правила комнаты'])
    expect(container.querySelector('details.rules-card')).toBeTruthy()
  })
  it('the action panel (after the players) appears for a debt with the bankruptcy button', () => {
    const g = createGame(players)
    g.phase = 'DEBT'; g.debt = { playerId: 'a', amount: 300, creditorId: null, resume: null }; g.players.a.cash = 100
    const { container } = renderGame(toPublicState(g, 'a'))
    const sections = [...container.querySelectorAll('.game-sidebar > section')]
    expect(sections[1].classList.contains('action-panel')).toBe(true)
    expect(within(sections[1]).getByRole('button', { name: 'Объявить банкротство' })).toBeTruthy()
    expect(sections[0].textContent).toContain('-$200') // 100 cash - 300 debt, shown negative
    expect(sections[0].querySelector('.money.is-negative')).toBeTruthy()
  })
  it('wide: chat column on the left; medium/narrow: a chat button instead', () => {
    const wide = renderGame(stateFor('a'), { width: 1500 })
    expect(wide.container.querySelector('.chat-column .chat-panel')).toBeTruthy()
    expect(wide.container.querySelector('.chat-fab')).toBeNull()
    cleanup()
    const medium = renderGame(stateFor('a'), { width: 1000 })
    expect(medium.container.querySelector('.chat-dock.medium .chat-fab')).toBeTruthy()
    expect(medium.container.querySelector('.chat-column')).toBeNull()
    cleanup()
    const narrow = renderGame(stateFor('a'), { width: 500 })
    expect(narrow.container.querySelector('.chat-dock.narrow .chat-fab')).toBeTruthy()
  })
})

describe('tile details', () => {
  it('clicking a property shows price, owner and the rent table; Escape closes it', () => {
    const { container } = renderGame(stateFor('a', (g) => { g.owners[1] = 'b'; g.buildings = { 1: 2 } }))
    fireEvent.click(container.querySelectorAll('.board-tile')[1])
    const popup = container.ownerDocument.querySelector('.tile-popup')
    expect(popup.textContent).toContain('Mediterranean Avenue')
    expect(popup.textContent).toContain('Bob')
    expect(popup.textContent).toContain('2 дома')
    expect(popup.querySelectorAll('.rent-table li')).toHaveLength(7)
    expect(popup.querySelector('.rent-table li.is-current').textContent).toContain('2 дома')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(container.ownerDocument.querySelector('.tile-popup')).toBeNull()
  })
  it('railroads, utilities and special tiles have details too', () => {
    const { container } = renderGame(stateFor('a'))
    const tile = (id) => container.querySelectorAll('.board-tile')[id]
    fireEvent.click(tile(5))
    expect(document.querySelector('.tile-popup').textContent).toContain('1 железная дорога')
    fireEvent.click(document.querySelector('.tile-overlay'))
    fireEvent.click(tile(12))
    expect(document.querySelector('.tile-popup').textContent).toContain('4× кубики')
    fireEvent.click(document.querySelector('.tile-overlay'))
    fireEvent.click(tile(4))
    expect(document.querySelector('.tile-popup').textContent).toContain('налог $200')
  })
  it('special tiles carry a glyph for the tiny-board mode', () => {
    const { container } = renderGame(stateFor('a'))
    expect(container.querySelectorAll('.board-tile')[0].dataset.glyph).toBe('★')
    expect(container.querySelectorAll('.board-tile')[7].dataset.glyph).toBe('?')
  })
})

describe('balance', () => {
  it('stacks +/- changes, newest on top, and removes each after 1.5s', () => {
    vi.useFakeTimers()
    const { container, rerender } = render(<Money value={1500} />)
    expect(container.querySelectorAll('.money-pop')).toHaveLength(0)
    rerender(<Money value={1550} />)
    act(() => { vi.advanceTimersByTime(600) })
    rerender(<Money value={1450} />)
    const pops = () => [...container.querySelectorAll('.money-pop')].map((n) => n.textContent)
    expect(pops()).toEqual(['-$100', '+$50']) // newest first = on top
    expect(container.querySelector('.money-pop.is-loss')).toBeTruthy()
    act(() => { vi.advanceTimersByTime(950) }) // the first one (+$50) is 1550ms old
    expect(pops()).toEqual(['-$100'])
    act(() => { vi.advanceTimersByTime(600) })
    expect(pops()).toEqual([])
  })
  it('negative values are red and formatted with a minus', () => {
    const { container } = render(<Money value={-70} />)
    expect(container.textContent).toBe('-$70')
    expect(container.querySelector('.money.is-negative')).toBeTruthy()
  })
})

describe('dice', () => {
  const pips = (container) => [...container.querySelectorAll('.die')].map((d) => d.querySelectorAll('.pip.on').length)
  it('shows real pips for the rolled values', () => {
    const { container } = render(<Dice dice={[3, 6]} rollKey={0} />)
    expect(pips(container)).toEqual([3, 6])
  })
  it('tumbles when a new roll arrives and settles on the values', () => {
    vi.useFakeTimers()
    const { container, rerender } = render(<Dice dice={[1, 1]} rollKey={0} />)
    expect(container.querySelector('.is-rolling')).toBeNull()
    rerender(<Dice dice={[4, 2]} rollKey={1} />)
    expect(container.querySelectorAll('.is-rolling')).toHaveLength(2)
    act(() => { vi.advanceTimersByTime(900) })
    expect(container.querySelector('.is-rolling')).toBeNull()
    expect(pips(container)).toEqual([4, 2])
  })
  it('blank dice before the first roll', () => {
    const { container } = render(<Dice dice={null} rollKey={0} />)
    expect(container.querySelectorAll('.die.is-blank')).toHaveLength(2)
  })
})

describe('sorting', () => {
  it('byColor groups properties by colour, then railroads, then utilities', () => {
    const g = createGame(players)
    for (const id of [39, 12, 5, 1, 21, 6, 28, 3]) g.owners[id] = 'a'
    const ids = toPublicState(g, 'a').assets.filter((x) => x.ownerId === 'a').sort(byColor).map((x) => x.id)
    expect(ids).toEqual([1, 3, 6, 21, 39, 5, 12, 28])
  })
})
