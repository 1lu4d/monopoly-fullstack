import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPresence } from './presence.js'

let disconnected
let reconnected
let offline
let presence
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-11-28T12:00:00Z'))
  disconnected = vi.fn()
  reconnected = vi.fn()
  offline = vi.fn()
  presence = createPresence({ graceMs: 60_000, onDisconnect: disconnected, onReconnect: reconnected, onOffline: offline })
})
afterEach(() => vi.useRealTimers())

describe('presence', () => {
  it('the countdown starts when the last connection drops, with a deadline everybody can read', () => {
    presence.connect('r', 'u', 's1')
    presence.disconnect('r', 'u', 's1')
    const deadline = Date.now() + 60_000
    expect(disconnected).toHaveBeenCalledWith('r', 'u', deadline)
    expect(presence.offline('r')).toEqual({ u: deadline })
  })
  it('announces a player as offline only after the grace period', () => {
    presence.connect('r', 'u', 's1')
    presence.disconnect('r', 'u', 's1')
    vi.advanceTimersByTime(59_999)
    expect(offline).not.toHaveBeenCalled()
    vi.advanceTimersByTime(2)
    expect(offline).toHaveBeenCalledWith('r', 'u')
    expect(presence.offline('r')).toEqual({}) // nothing left to count down
  })
  it('coming back in time cancels the countdown and says so', () => {
    presence.connect('r', 'u', 's1')
    presence.disconnect('r', 'u', 's1')
    vi.advanceTimersByTime(30_000)
    presence.connect('r', 'u', 's2')
    expect(reconnected).toHaveBeenCalledWith('r', 'u')
    expect(presence.offline('r')).toEqual({})
    vi.advanceTimersByTime(120_000)
    expect(offline).not.toHaveBeenCalled()
    expect(presence.isOnline('r', 'u')).toBe(true)
  })
  it('a first connection is not a "reconnect"', () => {
    presence.connect('r', 'u', 's1')
    expect(reconnected).not.toHaveBeenCalled()
  })
  it('another open tab keeps the player online (no countdown)', () => {
    presence.connect('r', 'u', 's1')
    presence.connect('r', 'u', 's2')
    presence.disconnect('r', 'u', 's1')
    vi.advanceTimersByTime(120_000)
    expect(disconnected).not.toHaveBeenCalled()
    expect(offline).not.toHaveBeenCalled()
    presence.disconnect('r', 'u', 's2')
    expect(disconnected).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(60_000)
    expect(offline).toHaveBeenCalledTimes(1)
  })
  it('rooms and players are tracked separately', () => {
    presence.connect('r1', 'u', 's1')
    presence.connect('r2', 'u', 's2')
    presence.disconnect('r1', 'u', 's1')
    expect(Object.keys(presence.offline('r1'))).toEqual(['u'])
    expect(presence.offline('r2')).toEqual({})
    vi.advanceTimersByTime(60_000)
    expect(offline).toHaveBeenCalledTimes(1)
    expect(offline).toHaveBeenCalledWith('r1', 'u')
    expect(presence.isOnline('r2', 'u')).toBe(true)
  })
  it('several players of one room count down independently', () => {
    presence.connect('r', 'a', 's1')
    presence.connect('r', 'b', 's2')
    presence.disconnect('r', 'a', 's1')
    vi.advanceTimersByTime(20_000)
    presence.disconnect('r', 'b', 's2')
    const times = presence.offline('r')
    expect(times.b - times.a).toBe(20_000)
    vi.advanceTimersByTime(40_000)
    expect(offline).toHaveBeenCalledWith('r', 'a')
    expect(offline).not.toHaveBeenCalledWith('r', 'b')
  })
  it('a player who was removed from the room is forgotten (no late removal, no countdown)', () => {
    presence.connect('r', 'u', 's1')
    presence.disconnect('r', 'u', 's1')
    presence.forget('r', 'u')
    expect(presence.offline('r')).toEqual({})
    vi.advanceTimersByTime(120_000)
    expect(offline).not.toHaveBeenCalled()
  })
  it('a connection that was never tracked (a spectator) starts no countdown', () => {
    presence.disconnect('r', 'spectator', 's9')
    expect(disconnected).not.toHaveBeenCalled()
    expect(presence.offline('r')).toEqual({})
  })
  it('the default grace period is 60 seconds', () => {
    const defaults = createPresence({ onOffline: offline })
    defaults.connect('r', 'u', 's1')
    defaults.disconnect('r', 'u', 's1')
    vi.advanceTimersByTime(59_999)
    expect(offline).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(offline).toHaveBeenCalled()
  })
  it('lists every connection that counts as "in the room"', () => {
    presence.connect('r', 'a', 's1')
    presence.connect('r', 'a', 's2')
    presence.connect('r2', 'b', 's3')
    expect(presence.tracked()).toEqual([
      { roomId: 'r', userId: 'a', socketId: 's1' },
      { roomId: 'r', userId: 'a', socketId: 's2' },
      { roomId: 'r2', userId: 'b', socketId: 's3' }
    ])
    presence.disconnect('r', 'a', 's1')
    presence.disconnect('r2', 'b', 's3')
    expect(presence.tracked()).toEqual([{ roomId: 'r', userId: 'a', socketId: 's2' }])
  })
})
