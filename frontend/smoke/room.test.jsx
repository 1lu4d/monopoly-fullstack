// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ACTIONS, DEFAULT_RULES, DEFAULT_SETTINGS } from '@monopoly/shared'
import { useGameStore } from '../src/features/game/gameStore.js'
import { useAuthStore } from '../src/features/auth/authStore.js'
import { WaitingRoom } from '../src/features/game/WaitingRoom.jsx'
import { GameScreen } from '../src/features/game/GameScreen.jsx'
import { SettingsPanel } from '../src/features/game/components/SettingsPanel.jsx'
import { ChatDock } from '../src/features/game/components/Chat.jsx'
import { TradeDialog } from '../src/features/game/components/TradeDialog.jsx'
import { TradesPanel } from '../src/features/game/components/TradesPanel.jsx'
import { room, players, stateFor, stubMatchMedia, createGame, toPublicState } from './helpers.jsx'

function renderRoom({ userId = 'a', width = 1500, roomData = room(), handlers = {} } = {}) {
  stubMatchMedia(width)
  useAuthStore.setState({ user: { id: userId, name: 'Me' } })
  const props = { sendAction: vi.fn(), sendChat: vi.fn(async () => ''), updateSettings: vi.fn(async () => true), kickPlayer: vi.fn(), leaveRoom: vi.fn(), ...handlers }
  useGameStore.setState({ room: roomData, connection: 'connected' })
  const view = render(<MemoryRouter><WaitingRoom room={roomData} connection="connected" {...props} /></MemoryRouter>)
  return { ...view, ...props }
}

beforeEach(() => { useGameStore.getState().reset() })
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('waiting room', () => {
  it('shows chat (with the invite link), the players and the settings; start needs the host', () => {
    const { container } = renderRoom()
    expect(container.querySelector('.chat-column .chat-invite input').value).toBe(`${window.location.origin}/room/abcd1234`)
    expect(container.querySelectorAll('.roster-player:not(.empty-slot)')).toHaveLength(3)
    expect(container.querySelectorAll('.empty-slot')).toHaveLength(3) // maxPlayers 6 - 3
    expect(container.querySelector('.settings-card')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Начать игру' }).disabled).toBe(false)
  })
  it('empty slots follow the maxPlayers setting', () => {
    const { container } = renderRoom({ roomData: room({ settings: { ...room().settings, maxPlayers: 4 } }) })
    expect(container.querySelectorAll('.empty-slot')).toHaveLength(1)
  })
  it('only the host sees kick buttons, and never for themselves', () => {
    const host = renderRoom({ userId: 'a' })
    const kicks = host.container.querySelectorAll('.kick-button')
    expect(kicks).toHaveLength(2)
    fireEvent.click(kicks[0])
    expect(host.kickPlayer).toHaveBeenCalledWith('b')
    cleanup()
    expect(renderRoom({ userId: 'b' }).container.querySelectorAll('.kick-button')).toHaveLength(0)
  })
  it('a guest cannot start the game and sees read-only settings', () => {
    const { container } = renderRoom({ userId: 'b' })
    expect(screen.getByRole('button', { name: 'Ожидаем, пока хост начнёт' }).disabled).toBe(true)
    const settings = container.querySelector('.settings-card')
    for (const control of settings.querySelectorAll('input, [role=switch], [role=radio]')) expect(control.disabled).toBe(true)
    expect(settings.textContent).toContain('Настройки меняет только хост')
    expect(settings.querySelector('.preset-row')).toBeNull()
  })
  it('the host starts the game', () => {
    const { sendAction } = renderRoom()
    fireEvent.click(screen.getByRole('button', { name: 'Начать игру' }))
    expect(sendAction).toHaveBeenCalledWith(ACTIONS.START)
  })
  it('the logo is a plain link: going to the home page only drops the connection (the countdown starts), it does not leave the room', () => {
    const { leaveRoom, container } = renderRoom()
    const logo = container.querySelector('a.wordmark')
    expect(logo.getAttribute('href')).toBe('/')
    fireEvent.click(logo)
    expect(leaveRoom).not.toHaveBeenCalled()
  })
  it('the "Leave room" button leaves at once', () => {
    const { leaveRoom } = renderRoom()
    fireEvent.click(screen.getByRole('button', { name: 'Покинуть комнату' }))
    expect(leaveRoom).toHaveBeenCalled()
  })
})

describe('settings panel', () => {
  const panel = (settings = DEFAULT_SETTINGS, editable = true) => {
    const onChange = vi.fn()
    const view = render(<SettingsPanel settings={settings} editable={editable} onChange={onChange} />)
    return { ...view, onChange }
  }
  it('does not list the single-valued liquidation setting', () => {
    const { container } = panel()
    expect(container.textContent).not.toContain('liquidation')
    expect(container.querySelectorAll('.setting-row')).toHaveLength(8) // players, cash, even building, supply, trading, auction, seconds, mandatory auction
  })
  it('toggles and choices send a one-key patch', () => {
    const { container, onChange } = panel()
    fireEvent.click(container.querySelector('#setting-evenBuilding'))
    expect(onChange).toHaveBeenLastCalledWith({ evenBuilding: false })
    fireEvent.click(container.querySelector('#setting-trading'))
    expect(onChange).toHaveBeenLastCalledWith({ trading: false })
    fireEvent.click(screen.getByRole('radio', { name: 'По очереди' }))
    expect(onChange).toHaveBeenLastCalledWith({ auction: 'turns' })
    fireEvent.click(screen.getByRole('radio', { name: 'Без ограничений' }))
    expect(onChange).toHaveBeenLastCalledWith({ buildingSupply: 'unlimited' })
  })
  it('seconds per bid only for the realtime auction', () => {
    const realtime = panel()
    expect(realtime.container.querySelector('#setting-auctionSeconds, .choice-group')).toBeTruthy()
    expect(realtime.container.textContent).toContain('Секунд на ставку')
    cleanup()
    expect(panel({ ...DEFAULT_SETTINGS, auction: 'turns' }).container.textContent).not.toContain('Секунд на ставку')
    cleanup()
    expect(panel({ ...DEFAULT_SETTINGS, auction: 'off' }).container.textContent).not.toContain('Секунд на ставку')
  })
  it('the mandatory-auction toggle sits with the auction settings and sends a one-key patch', () => {
    const { container, onChange } = panel()
    const row = container.querySelector('#setting-auctionMandatory').closest('.setting-row')
    expect(row.textContent).toContain('Обязательный аукцион')
    expect(row.textContent).toContain('Обязательность аукциона при отказе покупать по рыночной цене')
    expect(container.querySelector('#setting-auctionMandatory').getAttribute('aria-checked')).toBe('true') // on by default
    fireEvent.click(container.querySelector('#setting-auctionMandatory'))
    expect(onChange).toHaveBeenLastCalledWith({ auctionMandatory: false })
  })
  it('the mandatory-auction toggle is shown for both auction modes and hidden when auctions are off', () => {
    expect(panel({ ...DEFAULT_SETTINGS, auction: 'turns' }).container.querySelector('#setting-auctionMandatory')).toBeTruthy()
    cleanup()
    expect(panel({ ...DEFAULT_SETTINGS, auction: 'off' }).container.querySelector('#setting-auctionMandatory')).toBeNull()
  })
  it('a guest sees the toggle read-only', () => {
    const { container } = panel({ ...DEFAULT_SETTINGS, auctionMandatory: false }, false)
    const toggle = container.querySelector('#setting-auctionMandatory')
    expect(toggle.disabled).toBe(true)
    expect(toggle.getAttribute('aria-checked')).toBe('false')
  })
  it('seconds are offered as choices and sent as numbers', () => {
    const { onChange } = panel()
    fireEvent.click(screen.getByRole('radio', { name: '20 с' }))
    expect(onChange).toHaveBeenLastCalledWith({ auctionSeconds: 20 })
  })
  it('a range has a slider AND an input for a custom value (committed on Enter / blur, clamped)', () => {
    const { container, onChange } = panel()
    const number = container.querySelector('#setting-startingCash ~ .range-number')
    fireEvent.change(number, { target: { value: '2750' } })
    expect(onChange).not.toHaveBeenCalled() // still typing
    fireEvent.keyDown(number, { key: 'Enter' })
    expect(onChange).toHaveBeenLastCalledWith({ startingCash: 2750 })
    fireEvent.change(number, { target: { value: '99999' } })
    fireEvent.blur(number)
    expect(onChange).toHaveBeenLastCalledWith({ startingCash: 10000 }) // clamped to the maximum
    fireEvent.change(number, { target: { value: '5' } })
    fireEvent.blur(number)
    expect(onChange).toHaveBeenLastCalledWith({ startingCash: 500 })
  })
  it('the slider commits on release', () => {
    const { container, onChange } = panel()
    const slider = container.querySelector('input#setting-startingCash')
    fireEvent.change(slider, { target: { value: '3000' } })
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.pointerUp(slider)
    expect(onChange).toHaveBeenLastCalledWith({ startingCash: 3000 })
  })
  it('max players is a range between 2 and 6', () => {
    const { container } = panel()
    const slider = container.querySelector('input#setting-maxPlayers')
    expect([slider.min, slider.max]).toEqual(['2', '6'])
  })
  it('the Classic preset resets the RULES in one patch and never touches the room size', () => {
    const { onChange } = panel({ ...DEFAULT_SETTINGS, trading: false, startingCash: 3000, maxPlayers: 3 })
    fireEvent.click(screen.getByRole('button', { name: 'Классика' }))
    expect(onChange).toHaveBeenLastCalledWith(DEFAULT_RULES)
    expect(onChange.mock.calls.at(-1)[0]).not.toHaveProperty('maxPlayers')
  })
  it('the Classic preset stays selected whatever the max players is set to', () => {
    panel({ ...DEFAULT_SETTINGS, maxPlayers: 3 })
    expect(screen.getByRole('button', { name: 'Классика' }).className).toContain('is-selected')
    cleanup()
    panel({ ...DEFAULT_SETTINGS, maxPlayers: 2, trading: false })
    expect(screen.getByRole('button', { name: 'Классика' }).className).not.toContain('is-selected')
  })
  it('the Classic preset is marked as active when the settings match it', () => {
    panel()
    expect(screen.getByRole('button', { name: 'Классика' }).className).toContain('is-selected')
    cleanup()
    panel({ ...DEFAULT_SETTINGS, trading: false })
    expect(screen.getByRole('button', { name: 'Классика' }).className).not.toContain('is-selected')
  })
  it('the server value wins over a half-typed value', () => {
    const view = render(<SettingsPanel settings={DEFAULT_SETTINGS} editable onChange={() => {}} />)
    const number = view.container.querySelector('#setting-startingCash ~ .range-number')
    fireEvent.change(number, { target: { value: '777' } })
    view.rerender(<SettingsPanel settings={{ ...DEFAULT_SETTINGS, startingCash: 4000 }} editable onChange={() => {}} />)
    expect(view.container.querySelector('#setting-startingCash ~ .range-number').value).toBe('4000')
  })
  it('the in-game rules view shows the rules read-only without the lobby-only options', () => {
    const { maxPlayers, ...rules } = DEFAULT_SETTINGS
    const { container } = render(<SettingsPanel settings={rules} editable={false} showPresets={false} />)
    expect(container.textContent).not.toContain('Максимум игроков')
    expect(container.querySelector('.preset-row')).toBeNull()
    expect(container.textContent).not.toContain('меняет только хост')
    for (const control of container.querySelectorAll('input, [role=switch], [role=radio]')) expect(control.disabled).toBe(true)
  })
})

describe('chat', () => {
  const dock = (width, sendChat = vi.fn(async () => '')) => {
    stubMatchMedia(width)
    const view = render(<ChatDock roomId="abcd1234" sendChat={sendChat} />)
    return { ...view, sendChat }
  }
  it('sends trimmed text and clears the input; empty text is not sent', async () => {
    const { container, sendChat } = dock(1500)
    const input = container.querySelector('.chat-form input')
    const send = screen.getByRole('button', { name: 'Отправить' })
    expect(send.disabled).toBe(true)
    fireEvent.change(input, { target: { value: '   ' } })
    expect(send.disabled).toBe(true)
    fireEvent.change(input, { target: { value: '  привет  ' } })
    await act(async () => { fireEvent.submit(container.querySelector('.chat-form')) })
    expect(sendChat).toHaveBeenCalledWith('привет')
    expect(input.value).toBe('')
  })
  it('keeps the text and shows the reason when the server refuses', async () => {
    const { container } = dock(1500, vi.fn(async () => 'Не так быстро: одно сообщение в секунду.'))
    const input = container.querySelector('.chat-form input')
    fireEvent.change(input, { target: { value: 'раз' } })
    await act(async () => { fireEvent.submit(container.querySelector('.chat-form')) })
    expect(screen.getByRole('alert').textContent).toContain('одно сообщение в секунду')
    expect(input.value).toBe('раз')
  })
  it('limits the input to 200 characters', () => {
    const { container } = dock(1500)
    expect(container.querySelector('.chat-form input').maxLength).toBe(200)
  })
  it('renders user messages as plain text and system messages from the key', () => {
    useGameStore.setState({ messages: [
      { id: '1', at: Date.UTC(2026, 10, 27, 12, 0), kind: 'user', userId: 'b', name: 'Bob', color: 'blue', text: '<b>hi</b>' },
      { id: '2', at: 1, kind: 'system', key: 'player_joined', params: { name: 'Cat' } },
      { id: '3', at: 2, kind: 'system', key: 'game_started', params: {} }
    ] })
    const { container } = dock(1500)
    expect(container.querySelector('.chat-message p').textContent).toBe('<b>hi</b>')
    expect(container.querySelector('.chat-message b')).toBeNull() // not parsed as HTML
    const systems = [...container.querySelectorAll('.chat-system')].map((n) => n.textContent)
    expect(systems).toEqual(['Cat вошёл в комнату', 'Игра началась!'])
  })
  it('narrow/medium: the chat opens from the button and closes on a click outside', () => {
    const { container } = dock(1000)
    expect(container.querySelector('.chat-panel')).toBeNull()
    fireEvent.click(container.querySelector('.chat-fab'))
    expect(container.querySelector('.chat-sheet .chat-panel')).toBeTruthy()
    expect(container.querySelector('.chat-invite')).toBeTruthy() // the invite link is inside the chat
    fireEvent.mouseDown(container.querySelector('.chat-sheet .chat-header')) // inside: stays open
    expect(container.querySelector('.chat-panel')).toBeTruthy()
    fireEvent.mouseDown(container.querySelector('.chat-overlay')) // outside: closes
    expect(container.querySelector('.chat-panel')).toBeNull()
  })
  it('Escape closes the opened chat', () => {
    const { container } = dock(500)
    fireEvent.click(container.querySelector('.chat-fab'))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(container.querySelector('.chat-panel')).toBeNull()
  })
  it('counts unread messages on the button while closed and clears them when opened', () => {
    const { container } = dock(1000)
    const add = (n) => act(() => { for (let i = 0; i < n; i++) useGameStore.getState().addChatMessage({ id: `m${Math.random()}`, at: 1, kind: 'system', key: 'game_started', params: {} }) })
    add(3)
    expect(container.querySelector('.chat-badge').textContent).toBe('3')
    fireEvent.click(container.querySelector('.chat-fab'))
    expect(container.querySelector('.chat-badge')).toBeNull()
    add(2) // chat is open: nothing unread
    fireEvent.mouseDown(container.querySelector('.chat-overlay'))
    expect(container.querySelector('.chat-badge')).toBeNull()
  })
  it('in the wide layout the chat is always visible, so nothing is "unread"', () => {
    dock(1500)
    act(() => useGameStore.getState().addChatMessage({ id: 'x', at: 1, kind: 'system', key: 'game_started', params: {} }))
    expect(useGameStore.getState().unread).toBe(0)
  })
})

describe('trade window', () => {
  function tradeGame() {
    const g = createGame(players)
    Object.assign(g.owners, { 39: 'a', 5: 'a', 1: 'a', 12: 'a', 8: 'b', 6: 'b' })
    g.players.a.jailCards = 1
    g.players.b.jailCards = 2
    return toPublicState(g, 'a')
  }
  const open = (game, extra = {}) => {
    const sendAction = vi.fn(async () => true)
    const view = render(<TradeDialog game={game} sendAction={sendAction} pendingAction={null} onClose={vi.fn()} {...extra} />)
    return { ...view, sendAction }
  }
  const names = (column) => [...column.querySelectorAll('.trade-tile')].map((n) => n.textContent)

  it('lists properties by colour, then railroads and utilities, then the jail cards last', () => {
    const { container } = open(tradeGame())
    fireEvent.click(screen.getByRole('button', { name: /Bob/ }))
    const [mine, theirs] = container.querySelectorAll('.trade-column')
    expect(names(mine)).toEqual(['Mediterranean Avenue', 'Broadwalk', 'Reading Railroad', 'Electric Company', 'Выход из тюрьмы'].map((n) => expect.stringContaining(n.slice(0, 8))))
    expect(names(theirs).at(-1)).toBe('Выход из тюрьмы')
    expect(names(theirs).filter((n) => n === 'Выход из тюрьмы')).toHaveLength(2) // Bob has two, identical
  })
  it('jail cards have their own outline and are chosen one by one', () => {
    const { container, sendAction } = open(tradeGame())
    fireEvent.click(screen.getByRole('button', { name: /Bob/ }))
    const theirs = container.querySelectorAll('.trade-column')[1]
    const cards = theirs.querySelectorAll('.is-jail-card')
    expect(cards).toHaveLength(2)
    fireEvent.click(cards[1]) // the second card picks both
    expect(theirs.querySelectorAll('.is-jail-card.is-selected')).toHaveLength(2)
    fireEvent.click(cards[1]) // and clicking it again drops back to one
    expect(theirs.querySelectorAll('.is-jail-card.is-selected')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Предложить' }))
    expect(sendAction).toHaveBeenCalledWith(ACTIONS.TRADE_CREATE, {
      toId: 'b', offer: { cash: 0, tiles: [], jailCards: 0 }, request: { cash: 0, tiles: [], jailCards: 1 }
    })
  })
  it('a jail card alone makes a valid proposal; with nothing chosen the button is disabled', () => {
    const { container } = open(tradeGame())
    fireEvent.click(screen.getByRole('button', { name: /Bob/ }))
    expect(screen.getByRole('button', { name: 'Предложить' }).disabled).toBe(true)
    fireEvent.click(container.querySelectorAll('.trade-column')[0].querySelector('.is-jail-card'))
    expect(screen.getByRole('button', { name: 'Предложить' }).disabled).toBe(false)
  })
  it('streets of a colour set with buildings stay in the list, greyed out and not selectable', () => {
    const g = createGame(players)
    Object.assign(g.owners, { 1: 'a', 3: 'a' })
    g.buildings = { 1: 1 }
    const { container } = open(toPublicState(g, 'a'))
    fireEvent.click(screen.getByRole('button', { name: /Bob/ }))
    const tiles = container.querySelectorAll('.trade-column')[0].querySelectorAll('.trade-tile')
    expect(tiles).toHaveLength(2)
    expect([...tiles].every((t) => t.disabled)).toBe(true)
  })
  it('a counter-offer starts from the same deal seen from my side, jail cards included', () => {
    const game = tradeGame()
    const trade = { id: 7, fromId: 'b', toId: 'a', offer: { cash: 100, tiles: [8], jailCards: 1 }, request: { cash: 50, tiles: [39], jailCards: 1 } }
    const { container, sendAction } = open(game, { counterOf: trade })
    expect(container.textContent).toContain('Встречное предложение для Bob')
    expect(screen.queryByRole('button', { name: 'Назад' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Предложить взамен' }))
    expect(sendAction).toHaveBeenCalledWith(ACTIONS.TRADE_COUNTER, {
      tradeId: 7, offer: { cash: 50, tiles: [39], jailCards: 1 }, request: { cash: 100, tiles: [8], jailCards: 1 }
    })
  })
  it('trades panel: newest first, jail chips, counter button for the recipient', () => {
    const base = tradeGame()
    const game = {
      ...base,
      you: 'b',
      trades: [
        { id: 1, fromId: 'a', toId: 'b', offer: { cash: 10, tiles: [], jailCards: 0 }, request: { cash: 0, tiles: [], jailCards: 0 }, problem: null, canAccept: true, canDecline: true, canCancel: false, canCounter: true },
        { id: 2, fromId: 'a', toId: 'b', offer: { cash: 0, tiles: [], jailCards: 2 }, request: { cash: 0, tiles: [8], jailCards: 0 }, problem: null, canAccept: true, canDecline: true, canCancel: false, canCounter: true }
      ]
    }
    const { container } = render(<TradesPanel game={game} sendAction={vi.fn()} pendingAction={null} />)
    const items = [...container.querySelectorAll('.trade-item')]
    expect(items).toHaveLength(2)
    expect(items[0].textContent).toContain('Выход из тюрьмы ×2') // trade #2 is newer, so it is first
    expect(items[0].querySelector('.trade-chip.is-jail')).toBeTruthy()
    expect(within(items[0]).getByRole('button', { name: 'Встречное' })).toBeTruthy()
  })
})
