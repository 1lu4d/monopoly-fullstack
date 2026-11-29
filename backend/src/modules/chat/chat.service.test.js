import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CHAT_MAX_LENGTH } from '@monopoly/shared'

const log = vi.hoisted(() => [])
vi.mock('./chat.repository.js', () => ({
  append: async (roomId, message) => { log.push({ roomId, message }) },
  history: async () => log.map((entry) => entry.message)
}))
vi.mock('../rooms/rooms.service.js', () => ({
  getRoom: async () => ({ players: [{ id: 'a', name: 'Anna', color: 'red' }, { id: 'b', name: 'Bob', color: 'blue' }] })
}))

const chat = await import('./chat.service.js')
const failsWith = (promise, code) => expect(promise).rejects.toMatchObject({ code })
const anna = { sub: 'a' }
let clock = 1_000_000
beforeEach(() => { log.length = 0; clock += 10_000 }) // each test starts "long after" the previous one

describe('chat messages', () => {
  it('a message carries the sender, their colour and trimmed text', async () => {
    const message = await chat.send('r', anna, '  hello  ', clock)
    expect(message).toMatchObject({ kind: 'user', userId: 'a', name: 'Anna', color: 'red', text: 'hello', at: clock })
    expect(message.id).toBeTruthy()
    expect(log).toHaveLength(1)
  })
  it('empty, blank and non-text messages are rejected', async () => {
    for (const text of ['', '   ', '\n\t', undefined, null, 5, {}]) {
      await failsWith(chat.send('r', anna, text, clock), 'CHAT_EMPTY')
    }
    expect(log).toHaveLength(0)
  })
  it(`messages longer than ${CHAT_MAX_LENGTH} characters are rejected`, async () => {
    await failsWith(chat.send('r', anna, 'x'.repeat(CHAT_MAX_LENGTH + 1), clock), 'CHAT_TOO_LONG')
    await expect(chat.send('r', anna, 'x'.repeat(CHAT_MAX_LENGTH), clock)).resolves.toBeDefined()
  })
  it('players write with their colour; spectators are marked as such', async () => {
    expect((await chat.send('r', anna, 'hi', clock)).spectator).toBe(false)
    const watcher = await chat.send('r', { sub: 'watcher', name: 'Wendy' }, 'hi', clock)
    expect(watcher).toMatchObject({ name: 'Wendy', userId: 'watcher', spectator: true })
    expect(watcher.color).not.toBe('red')
  })
  it('allows one message per second per player', async () => {
    await chat.send('r', anna, 'one', clock)
    await failsWith(chat.send('r', anna, 'two', clock + 999), 'CHAT_RATE_LIMITED')
    await expect(chat.send('r', anna, 'two', clock + 1000)).resolves.toBeDefined()
  })
  it('the limit is per player and per room', async () => {
    await chat.send('r', anna, 'one', clock)
    await expect(chat.send('r', { sub: 'b' }, 'hi', clock)).resolves.toBeDefined()
    await expect(chat.send('other', anna, 'hi', clock)).resolves.toBeDefined()
  })
  it('a rejected message does not use up the rate limit', async () => {
    await failsWith(chat.send('r', anna, '   ', clock), 'CHAT_EMPTY')
    await expect(chat.send('r', anna, 'hi', clock)).resolves.toBeDefined()
  })
  it('markup is kept as plain text (the client escapes it)', async () => {
    expect((await chat.send('r', anna, '<b>hi</b>', clock)).text).toBe('<b>hi</b>')
  })
})

describe('system messages', () => {
  it('carry a key and params, never text', async () => {
    const message = await chat.system('r', 'player_joined', { name: 'Anna' }, clock)
    expect(message).toMatchObject({ kind: 'system', key: 'player_joined', params: { name: 'Anna' }, at: clock })
    expect(message).not.toHaveProperty('text')
    expect(log).toHaveLength(1)
  })
})
