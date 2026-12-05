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
import { Dice, ROLL_MS } from '../src/features/game/components/Dice.jsx'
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
  // 3D cubes: every die has 6 faces; the value is on data-value and that face carries the right pips
  const values = (container) => [...container.querySelectorAll('.die')].map((d) => Number(d.dataset.value))
  const pipsOfFace = (container, index, face) => container.querySelectorAll('.die')[index].querySelectorAll(`.die-face[data-face="${face}"] .pip.on`).length
  it('shows real pips for the rolled values', () => {
    const { container } = render(<Dice dice={[3, 6]} rollKey={0} />)
    expect(values(container)).toEqual([3, 6])
    expect(container.querySelectorAll('.die')[0].querySelectorAll('.die-face')).toHaveLength(6)
    expect([1, 2, 3, 4, 5, 6].map((face) => pipsOfFace(container, 1, face))).toEqual([1, 2, 3, 4, 5, 6])
  })
  it('is thrown when a new roll arrives and settles on the values', () => {
    vi.useFakeTimers()
    const { container, rerender } = render(<Dice dice={[1, 1]} rollKey={0} />)
    expect(container.querySelector('.is-rolling')).toBeNull()
    rerender(<Dice dice={[4, 2]} rollKey={1} />)
    expect(container.querySelectorAll('.is-rolling')).toHaveLength(2)
    act(() => { vi.advanceTimersByTime(ROLL_MS + 100) })
    expect(container.querySelector('.is-rolling')).toBeNull()
    expect(values(container)).toEqual([4, 2])
  })
  it('blank dice before the first roll', () => {
    const { container } = render(<Dice dice={null} rollKey={0} />)
    expect(container.querySelectorAll('.die.is-blank')).toHaveLength(2)
    expect(container.querySelector('.pip.on')).toBeNull()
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

describe('your assets', () => {
  const owned = (g) => { Object.assign(g.owners, { 39: 'a', 5: 'a', 1: 'a', 12: 'a' }) }
  const list = (container) => container.querySelectorAll('.game-sidebar .asset-list li')
  it('lists the properties by colour and the Get Out of Jail Free cards last, all alike', () => {
    const { container } = renderGame(stateFor('a', (g) => { owned(g); g.players.a.jailCards = 2 }))
    const names = [...list(container)].map((li) => li.querySelector('.asset-name').textContent)
    expect(names.map((n) => n.slice(0, 8))).toEqual(['Mediterr', 'Broadwal', 'Reading ', 'Electric', 'Выход из', 'Выход из'])
    expect(container.querySelectorAll('.asset-jail')).toHaveLength(2)
    expect([...list(container)].slice(-2).every((li) => li.classList.contains('asset-jail'))).toBe(true)
    expect(container.querySelector('.asset-jail button.asset-name').textContent).toBe('Выход из тюрьмы')
    expect(container.querySelector('.asset-jail').querySelectorAll('button')).toHaveLength(1) // nothing to build or sell
  })
  it('the counter includes the jail cards; with only a jail card the list is not empty', () => {
    const { container } = renderGame(stateFor('a', (g) => { owned(g); g.players.a.jailCards = 1 }))
    expect([...container.querySelectorAll('.sidebar-title')].find((t) => t.textContent.includes('Ваши активы')).querySelector('span').textContent).toBe('5')
    cleanup()
    const only = renderGame(stateFor('a', (g) => { g.players.a.jailCards = 1 }))
    expect(only.container.textContent).not.toContain('Пока у вас нет недвижимости')
    expect(only.container.querySelectorAll('.asset-jail')).toHaveLength(1)
  })
  it('no jail cards: no jail rows', () => {
    const { container } = renderGame(stateFor('a', owned))
    expect(container.querySelectorAll('.asset-jail')).toHaveLength(0)
  })
  it('clicking a property card in the list opens the same details window as clicking it on the board', () => {
    const { container } = renderGame(stateFor('a', (g) => { owned(g); g.buildings = {} }))
    fireEvent.click(within(list(container)[0]).getByRole('button', { name: /Mediterranean/ }))
    const fromList = document.querySelector('.tile-popup').innerHTML
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(document.querySelector('.tile-popup')).toBeNull()
    fireEvent.click(container.querySelectorAll('.board-tile')[1])
    expect(document.querySelector('.tile-popup').innerHTML).toBe(fromList)
    expect(document.querySelectorAll('.rent-table li')).toHaveLength(7)
  })
  it('clicking a railroad card shows its rent table too', () => {
    const { container } = renderGame(stateFor('a', owned))
    fireEvent.click(within(container.querySelector('.game-sidebar .asset-list')).getByRole('button', { name: /Reading/ }))
    expect(document.querySelector('.tile-popup').textContent).toContain('4 железные дороги')
  })
  it('clicking a jail card shows the hint about the card', () => {
    const { container } = renderGame(stateFor('a', (g) => { g.players.a.jailCards = 1 }))
    fireEvent.click(container.querySelector('.asset-jail button'))
    const popup = document.querySelector('.tile-popup')
    expect(popup.querySelector('h2').textContent).toBe('Выход из тюрьмы')
    expect(popup.textContent).toContain('штрафа $50')
    expect(popup.textContent).toContain('обменять')
    expect(popup.querySelector('.rent-table')).toBeNull()
    fireEvent.click(document.querySelector('.tile-overlay')) // click outside closes it
    expect(document.querySelector('.tile-popup')).toBeNull()
  })
  it('the sell / build buttons do not open the details window', () => {
    const { container, sendAction } = renderGame(stateFor('a', owned))
    fireEvent.click(within(list(container)[0]).getByRole('button', { name: /Продать/ }))
    expect(document.querySelector('.tile-popup')).toBeNull()
  })
})

describe('the hint about a refused purchase', () => {
  const onUnowned = (rules = {}) => stateFor('a', (g) => {
    g.phase = 'ACTION'
    g.players.a.pos = 6
    Object.assign(g.rules, rules)
  })
  it('says the property goes to auction when the auction is mandatory', () => {
    const { container } = renderGame(onUnowned())
    expect(container.querySelector('.landed-card').textContent).toContain('она уйдёт на аукцион')
    expect(screen.getByRole('button', { name: 'Выставить на аукцион' })).toBeTruthy()
  })
  it('does not say so when the auction is not mandatory, but the Auction button stays', () => {
    const { container } = renderGame(onUnowned({ auctionMandatory: false }))
    expect(container.querySelector('.landed-card').textContent).not.toContain('она уйдёт на аукцион')
    expect(screen.getByRole('button', { name: 'Выставить на аукцион' })).toBeTruthy()
  })
  it('without auctions there is neither button nor hint', () => {
    const { container } = renderGame(onUnowned({ auction: 'off' }))
    expect(container.querySelector('.landed-card').textContent).not.toContain('аукцион')
    expect(screen.queryByRole('button', { name: 'Выставить на аукцион' })).toBeNull()
  })
})
