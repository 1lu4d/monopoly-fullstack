// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { useGameStore } from '../src/features/game/gameStore.js'
import { useAuthStore } from '../src/features/auth/authStore.js'
import { GameScreen } from '../src/features/game/GameScreen.jsx'
import { WaitingRoom } from '../src/features/game/WaitingRoom.jsx'
import { SeatGate, SpectatorNotice } from '../src/features/game/SeatGate.jsx'
import { OfflineBadge } from '../src/features/game/components/OfflineBadge.jsx'
import { ChatPanel } from '../src/features/game/components/Chat.jsx'
import { seatInfo } from '../src/features/game/seats.js'
import { room, players, stateFor, stubMatchMedia, createGame, toPublicState } from './helpers.jsx'

const T = Date.UTC(2026, 10, 28, 12, 0, 0)
beforeEach(() => { useGameStore.getState().reset(); useAuthStore.setState({ user: { id: 'w', name: 'Watcher' } }); stubMatchMedia(1500) })
afterEach(() => { cleanup(); vi.useRealTimers() })

const gate = (roomData, { started = false, takeSeat = vi.fn() } = {}) => {
  const view = render(<SeatGate room={roomData} userId="w" started={started} takeSeat={takeSeat}><div data-testid="page">page</div></SeatGate>)
  return { ...view, takeSeat }
}
const fullRoom = (extra = {}) => room({ settings: { ...room().settings, maxPlayers: 3 }, ...extra }) // a,b,c sit: full
const freeRoom = (extra = {}) => room({ settings: { ...room().settings, maxPlayers: 6 }, ...extra })

describe('seatInfo', () => {
  it('tells who sits, who played and left, and whether a seat is free', () => {
    expect(seatInfo(freeRoom(), 'a')).toMatchObject({ seated: true, eliminated: false, seatsFree: true, canTakeSeat: false })
    expect(seatInfo(freeRoom(), 'w')).toMatchObject({ seated: false, canTakeSeat: true })
    expect(seatInfo(fullRoom(), 'w')).toMatchObject({ seatsFree: false, canTakeSeat: false })
    expect(seatInfo(freeRoom({ eliminated: ['w'] }), 'w')).toMatchObject({ eliminated: true, canTakeSeat: false })
  })
})

describe('the seat gate: what a newcomer sees', () => {
  it('someone who sits at the table sees the page as it is', () => {
    const view = render(<SeatGate room={freeRoom()} userId="a" started takeSeat={vi.fn()}><div data-testid="page" /></SeatGate>)
    expect(view.container.querySelector('.is-blurred')).toBeNull()
    expect(view.container.querySelector('.seat-overlay')).toBeNull()
  })
  it('room full, game not started: the page is blurred with "Game is full" and Watch only', () => {
    const { container, takeSeat } = gate(fullRoom())
    expect(container.querySelector('.is-blurred [data-testid=page]')).toBeTruthy()
    expect(screen.getByText('Игра заполнена')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Наблюдать' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Войти в игру' })).toBeNull() // only when there is a seat
    expect(takeSeat).not.toHaveBeenCalled()
  })
  it('Watch removes the blur and the card', () => {
    const { container } = gate(fullRoom())
    fireEvent.click(screen.getByRole('button', { name: 'Наблюдать' }))
    expect(container.querySelector('.is-blurred')).toBeNull()
    expect(container.querySelector('.seat-overlay')).toBeNull()
    expect(container.querySelector('[data-testid=page]')).toBeTruthy()
  })
  it('running game with a free seat: blurred game with "Join the game" (asks to confirm by pressing)', () => {
    const { container, takeSeat } = gate(freeRoom({ status: 'playing' }), { started: true })
    expect(container.querySelector('.is-blurred')).toBeTruthy()
    expect(screen.getByText('Игра уже идёт')).toBeTruthy()
    expect(takeSeat).not.toHaveBeenCalled() // nothing happens until they press the button
    fireEvent.click(screen.getByRole('button', { name: 'Войти в игру' }))
    expect(takeSeat).toHaveBeenCalledTimes(1)
  })
  it('running game with a free seat: they may still just watch', () => {
    const { container } = gate(freeRoom({ status: 'playing' }), { started: true })
    fireEvent.click(screen.getByRole('button', { name: 'Только наблюдать' }))
    expect(container.querySelector('.seat-overlay')).toBeNull()
  })
  it('running game, every seat taken: "Game is full" + Watch', () => {
    gate(fullRoom({ status: 'playing' }), { started: true })
    expect(screen.getByText('Игра заполнена')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Войти в игру' })).toBeNull()
  })
  it('lobby with a free seat: they just join, no card, no confirmation', () => {
    const { container, takeSeat } = gate(freeRoom())
    expect(takeSeat).toHaveBeenCalledTimes(1)
    expect(container.querySelector('.seat-overlay')).toBeNull()
    expect(container.querySelector('.is-blurred')).toBeNull()
  })
  it('lobby: the automatic join happens only once', () => {
    const view = gate(freeRoom())
    view.rerender(<SeatGate room={freeRoom()} userId="w" started={false} takeSeat={view.takeSeat}><div /></SeatGate>)
    expect(view.takeSeat).toHaveBeenCalledTimes(1)
  })
  it('someone who played and left goes straight to watching (no card)', () => {
    const { container } = gate(freeRoom({ status: 'playing', eliminated: ['w'] }), { started: true })
    expect(container.querySelector('.seat-overlay')).toBeNull()
    expect(container.querySelector('[data-testid=page]')).toBeTruthy()
  })
  it('once they sit down the card goes away', () => {
    const view = gate(freeRoom({ status: 'playing' }), { started: true })
    const seated = freeRoom({ status: 'playing', players: [...players, { id: 'w', name: 'Watcher', color: 'orange' }] })
    view.rerender(<SeatGate room={seated} userId="w" started takeSeat={view.takeSeat}><div data-testid="page" /></SeatGate>)
    expect(view.container.querySelector('.seat-overlay')).toBeNull()
  })
})

describe('the spectator notice', () => {
  const notice = (roomData, takeSeat = vi.fn()) => ({ ...render(<SpectatorNotice room={roomData} userId="w" takeSeat={takeSeat} />), takeSeat })
  it('nothing for someone who sits', () => {
    expect(render(<SpectatorNotice room={freeRoom()} userId="a" takeSeat={vi.fn()} />).container.textContent).toBe('')
  })
  it('a spectator sees "you are watching" and the join button only when a seat is free', () => {
    const { takeSeat } = notice(freeRoom())
    expect(screen.getByText('Вы наблюдаете')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Войти в игру' }))
    expect(takeSeat).toHaveBeenCalled()
    cleanup()
    notice(fullRoom())
    expect(screen.queryByRole('button', { name: 'Войти в игру' })).toBeNull()
  })
  it('a player who left is told they can only watch and gets no join button', () => {
    notice(freeRoom({ eliminated: ['w'] }))
    expect(screen.getByText(/можно только наблюдать/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Войти в игру' })).toBeNull()
  })
})

describe('the disconnect badge', () => {
  it('shows the minutes and seconds left, measured on the SERVER clock', () => {
    vi.useFakeTimers()
    vi.setSystemTime(T + 5_000) // our clock is 5 s ahead of the server's
    const { container } = render(<OfflineBadge deadline={T + 60_000} serverTime={T} />)
    expect(container.textContent).toBe('1:00')
    act(() => { vi.advanceTimersByTime(17_000) })
    expect(container.textContent).toBe('0:43')
    act(() => { vi.advanceTimersByTime(60_000) })
    expect(container.textContent).toBe('0:00') // never negative
    expect(container.querySelector('.offline-badge svg')).toBeTruthy()
  })
  it('pads the seconds', () => {
    vi.useFakeTimers()
    vi.setSystemTime(T)
    expect(render(<OfflineBadge deadline={T + 65_000} serverTime={T} />).container.textContent).toBe('1:05')
  })
})

function gameScreen(viewer, { roomExtra = {}, tweak = () => {} } = {}) {
  useAuthStore.setState({ user: { id: viewer, name: viewer } })
  const roomData = room({ status: 'playing', ...roomExtra })
  const game = stateFor(viewer, tweak)
  useGameStore.setState({ room: roomData, game, connection: 'connected', events: [], messages: [] })
  return render(<MemoryRouter><GameScreen room={roomData} game={game} connection="connected" error="" pendingAction={null} sendAction={vi.fn()} sendChat={vi.fn(async () => '')} takeSeat={vi.fn()} /></MemoryRouter>)
}

describe('the game screen with disconnected and removed players', () => {
  it('a disconnected player gets the red badge with the countdown in the list and a red ring on the board', () => {
    vi.useFakeTimers()
    vi.setSystemTime(T)
    const { container } = gameScreen('a', { roomExtra: { offline: { b: T + 42_000 }, serverTime: T } })
    const rows = [...container.querySelectorAll('.game-player')]
    expect(rows[0].querySelector('.offline-badge')).toBeNull()
    expect(rows[1].querySelector('.offline-badge').textContent).toBe('0:42')
    expect(container.querySelector('.board .tile-tokens span.is-offline')).toBeTruthy()
    expect(container.querySelectorAll('.offline-badge')).toHaveLength(1)
  })
  it('a player who was removed shows as "left"; their token is gone from the board', () => {
    const { container } = gameScreen('a', { tweak: (g) => { g.players.c.bankrupt = true; g.players.c.left = true } })
    const rows = [...container.querySelectorAll('.game-player')]
    expect(rows[2].textContent).toContain('Вышел из игры')
    expect(rows[2].className).toContain('bankrupt')
    expect(container.querySelectorAll('.board .tile-tokens span')).toHaveLength(2) // a and b are on Start, c is not
    expect(container.querySelectorAll('.board-center-players span')).toHaveLength(2)
  })
  it('a bankrupt player shows as bankrupt and also leaves the board', () => {
    const { container } = gameScreen('a', { tweak: (g) => { g.players.c.bankrupt = true } })
    expect([...container.querySelectorAll('.game-player')][2].textContent).toContain('Банкрот')
    expect(container.querySelectorAll('.board-center-players span')).toHaveLength(2)
  })
})

describe('the game screen for a spectator', () => {
  it('shows the board, players, events and rules, but no controls, trades or assets', () => {
    const { container } = gameScreen('w', { roomExtra: { spectators: 3 } })
    expect(container.querySelectorAll('.board-tile')).toHaveLength(40)
    const titles = [...container.querySelectorAll('.game-sidebar > section h2, .game-sidebar > details summary')].map((n) => n.textContent)
    expect(titles).toEqual(['Игроки', 'События', 'Правила комнаты'])
    expect(container.querySelector('.board-center').querySelectorAll('button')).toHaveLength(0)
    expect(container.querySelector('.board-center').textContent).toContain('Ходит Anna')
    expect(container.querySelector('.action-panel')).toBeNull()
    expect(container.textContent).toContain('Наблюдают: 3')
    expect(container.querySelector('.spectator-pill').textContent).toBe('Вы наблюдаете')
  })
  it('no debt panel for a spectator while somebody is in debt', () => {
    const { container } = gameScreen('w', { tweak: (g) => { g.phase = 'DEBT'; g.debt = { playerId: 'a', amount: 100, creditorId: null, resume: null } } })
    expect(container.querySelector('.action-panel')).toBeNull()
    expect(container.querySelector('.board-center').textContent).toContain('гасит долг')
  })
  it('tile details still work for a spectator', () => {
    const { container } = gameScreen('w')
    fireEvent.click(container.querySelectorAll('.board-tile')[1])
    expect(document.querySelector('.tile-popup').textContent).toContain('Mediterranean Avenue')
  })
  it('a spectator sees the join button in the top bar only while a seat is free', () => {
    expect(gameScreen('w').container.querySelector('.spectator-notice button')).toBeTruthy()
    cleanup()
    expect(gameScreen('w', { roomExtra: { settings: { ...room().settings, maxPlayers: 3 } } }).container.querySelector('.spectator-notice button')).toBeNull()
  })
  it('a player does not see the spectator notice', () => {
    expect(gameScreen('a').container.querySelector('.spectator-notice')).toBeNull()
  })
  it('the display room player count counts the people sitting', () => {
    const { container } = gameScreen('w')
    expect(container.querySelector('.game-sidebar .sidebar-title span').textContent).toBe('3/6')
  })
})

describe('the waiting room for a spectator', () => {
  const waiting = (extra = {}) => {
    useAuthStore.setState({ user: { id: 'w', name: 'Watcher' } })
    const roomData = room(extra)
    useGameStore.setState({ room: roomData, connection: 'connected' })
    return render(<MemoryRouter><WaitingRoom room={roomData} connection="connected" sendAction={vi.fn()} sendChat={vi.fn(async () => '')} updateSettings={vi.fn()} kickPlayer={vi.fn()} takeSeat={vi.fn()} leaveRoom={vi.fn()} /></MemoryRouter>)
  }
  it('has no start button, shows who is watching, and read-only settings', () => {
    const { container } = waiting({ spectators: 2, settings: { ...room().settings, maxPlayers: 3 } })
    expect(screen.queryByRole('button', { name: /Начать игру|Ожидаем, пока хост начнёт/ })).toBeNull()
    expect(container.textContent).toContain('Вы наблюдаете')
    expect(container.textContent).toContain('Наблюдают: 2')
    for (const control of container.querySelectorAll('.settings-card input, .settings-card [role=switch]')) expect(control.disabled).toBe(true)
    expect(container.querySelectorAll('.kick-button')).toHaveLength(0)
  })
  it('shows the countdown of a disconnected player in the list of players', () => {
    vi.useFakeTimers()
    vi.setSystemTime(T)
    const { container } = waiting({ offline: { b: T + 30_000 }, serverTime: T })
    expect(container.querySelectorAll('.roster-player')[1].querySelector('.offline-badge').textContent).toBe('0:30')
  })
})

describe('chat: spectators', () => {
  it('a message from a spectator carries the tag', () => {
    useGameStore.setState({ messages: [
      { id: '1', at: T, kind: 'user', userId: 'w', name: 'Wendy', color: '#8fa196', spectator: true, text: 'go go' },
      { id: '2', at: T, kind: 'user', userId: 'a', name: 'Anna', color: 'red', spectator: false, text: 'hi' }
    ] })
    const { container } = render(<ChatPanel roomId="r" sendChat={vi.fn()} />)
    const tags = [...container.querySelectorAll('.chat-message')].map((m) => m.querySelector('.chat-tag')?.textContent ?? null)
    expect(tags).toEqual(['наблюдатель', null])
  })
})
