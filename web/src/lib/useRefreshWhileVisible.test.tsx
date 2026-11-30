// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from '../ui/test-utils'
import { useRefreshWhileVisible } from './useRefreshWhileVisible'

let visibility: DocumentVisibilityState = 'visible'
Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility })
const show = (v: DocumentVisibilityState) => { visibility = v; document.dispatchEvent(new Event('visibilitychange')) }

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers(); visibility = 'visible' })

async function mount(busy?: { current: number }) {
  const refresh = vi.fn()
  function Probe() {
    useRefreshWhileVisible(refresh, 1000, busy)
    return null
  }
  const r = await render(<Probe />)
  return { refresh, unmount: r.unmount }
}

describe('useRefreshWhileVisible', () => {
  it('refreshes on mount and on every interval while visible', async () => {
    const { refresh } = await mount()
    expect(refresh).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(3000)
    expect(refresh).toHaveBeenCalledTimes(4)
  })

  it('pauses while hidden and refreshes on return', async () => {
    const { refresh } = await mount()
    show('hidden')
    vi.advanceTimersByTime(5000)
    expect(refresh).toHaveBeenCalledTimes(1)
    show('visible')
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('refreshes when the browser comes back online, only while visible', async () => {
    const { refresh } = await mount()
    window.dispatchEvent(new Event('online'))
    expect(refresh).toHaveBeenCalledTimes(2)
    visibility = 'hidden'
    window.dispatchEvent(new Event('online'))
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('skips interval ticks while busy, but not a return to the page', async () => {
    const busy = { current: 1 }
    const { refresh } = await mount(busy)
    vi.advanceTimersByTime(3000)
    expect(refresh).toHaveBeenCalledTimes(1)
    show('visible')
    expect(refresh).toHaveBeenCalledTimes(2)
    busy.current = 0
    vi.advanceTimersByTime(1000)
    expect(refresh).toHaveBeenCalledTimes(3)
  })

  it('stops after unmount', async () => {
    const { refresh, unmount } = await mount()
    await unmount()
    vi.advanceTimersByTime(3000)
    show('visible')
    window.dispatchEvent(new Event('online'))
    expect(refresh).toHaveBeenCalledTimes(1)
  })
})
