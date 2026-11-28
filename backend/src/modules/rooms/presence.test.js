import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPresence } from './presence.js'

let offline
let online
let presence
beforeEach(() => {
  vi.useFakeTimers()
  offline = vi.fn()
  online = vi.fn()
  presence = createPresence({ graceMs: 15_000, onOffline: offline, onOnline: online })
})
afterEach(() => vi.useRealTimers())

describe('presence', () => {
  it('announces a player as offline only after the grace period', () => {
    presence.connect('r', 'u', 's1')
    presence.disconnect('r', 'u', 's1')
    vi.advanceTimersByTime(14_999)
    expect(offline).not.toHaveBeenCalled()
    vi.advanceTimersByTime(2)
    expect(offline).toHaveBeenCalledWith('r', 'u')
  })
  it('a quick reconnect (page refresh) is not announced at all', () => {
    presence.connect('r', 'u', 's1')
    presence.disconnect('r', 'u', 's1')
    vi.advanceTimersByTime(3_000)
    presence.connect('r', 'u', 's2')
    vi.advanceTimersByTime(60_000)
    expect(offline).not.toHaveBeenCalled()
    expect(online).not.toHaveBeenCalled()
    expect(presence.isOnline('r', 'u')).toBe(true)
  })
  it('another open tab keeps the player online', () => {
    presence.connect('r', 'u', 's1')
    presence.connect('r', 'u', 's2')
    presence.disconnect('r', 'u', 's1')
    vi.advanceTimersByTime(60_000)
    expect(offline).not.toHaveBeenCalled()
    presence.disconnect('r', 'u', 's2')
    vi.advanceTimersByTime(15_000)
    expect(offline).toHaveBeenCalledTimes(1)
  })
  it('coming back after being announced offline is announced as online', () => {
    presence.connect('r', 'u', 's1')
    presence.disconnect('r', 'u', 's1')
    vi.advanceTimersByTime(20_000)
    presence.connect('r', 'u', 's2')
    expect(online).toHaveBeenCalledWith('r', 'u')
    presence.connect('r', 'u', 's3') // a second tab is not "coming back"
    expect(online).toHaveBeenCalledTimes(1)
  })
  it('rooms and players are tracked separately', () => {
    presence.connect('r1', 'u', 's1')
    presence.connect('r2', 'u', 's2')
    presence.disconnect('r1', 'u', 's1')
    vi.advanceTimersByTime(15_000)
    expect(offline).toHaveBeenCalledTimes(1)
    expect(offline).toHaveBeenCalledWith('r1', 'u')
    expect(presence.isOnline('r2', 'u')).toBe(true)
  })
  it('a player who was removed from the room is forgotten (no late announcement)', () => {
    presence.connect('r', 'u', 's1')
    presence.disconnect('r', 'u', 's1')
    presence.forget('r', 'u')
    vi.advanceTimersByTime(60_000)
    expect(offline).not.toHaveBeenCalled()
  })
})
