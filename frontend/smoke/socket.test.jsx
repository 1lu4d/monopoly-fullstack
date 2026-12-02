// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const fake = vi.hoisted(() => ({ on: () => {}, off: () => {}, connect: () => {}, disconnect: () => {} }))
vi.mock('../src/lib/socket.js', () => ({ getSocket: () => fake, emit: async () => ({}) }))

const { useGameSocket } = await import('../src/features/game/useGameSocket.js')

function Probe({ roomId = 'r1' }) {
  useGameSocket(roomId)
  return null
}
const show = (persisted) => {
  const event = new Event('pageshow')
  event.persisted = persisted
  window.dispatchEvent(event)
}

beforeEach(() => {
  for (const method of ['on', 'off', 'connect', 'disconnect']) fake[method] = vi.fn()
})
afterEach(() => cleanup())

describe('leaving the page', () => {
  const mount = () => render(<MemoryRouter><Probe /></MemoryRouter>)

  it('connects when the room page opens', () => {
    mount()
    expect(fake.connect).toHaveBeenCalledTimes(1)
  })
  it('says goodbye to the server when the page is hidden (tab closed, other address typed, back)', () => {
    mount()
    window.dispatchEvent(new Event('pagehide'))
    expect(fake.disconnect).toHaveBeenCalledTimes(1)
  })
  it('a page brought back from the back/forward cache connects again (and joins the room)', () => {
    mount()
    fake.connect.mockClear()
    show(true)
    expect(fake.connect).toHaveBeenCalledTimes(1)
  })
  it('an ordinary page show does not reconnect', () => {
    mount()
    fake.connect.mockClear()
    show(false)
    expect(fake.connect).not.toHaveBeenCalled()
  })
  it('leaving through the app (unmount) disconnects once and removes the page listeners', () => {
    const view = mount()
    view.unmount()
    expect(fake.disconnect).toHaveBeenCalledTimes(1)
    window.dispatchEvent(new Event('pagehide'))
    show(true)
    expect(fake.disconnect).toHaveBeenCalledTimes(1)
    expect(fake.connect).toHaveBeenCalledTimes(1) // only the first connect
  })
  it('going to another room disconnects from the old one and connects for the new one', () => {
    const view = render(<MemoryRouter><Probe roomId="a" /></MemoryRouter>)
    view.rerender(<MemoryRouter><Probe roomId="b" /></MemoryRouter>)
    expect(fake.disconnect).toHaveBeenCalledTimes(1)
    expect(fake.connect).toHaveBeenCalledTimes(2)
  })
})
