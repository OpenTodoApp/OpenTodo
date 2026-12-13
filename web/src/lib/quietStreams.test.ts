// @vitest-environment happy-dom
// Print… closes the live streams first (GitHub issue #2767): Safari holds window.print()
// while a load of the page is open, and an EventSource never ends.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { holdStreams, quiet, registerStream } from './quietStreams'
import { PRINT_QUIET_MS, printList } from '../app/menus/printItem'

const offs: (() => void)[] = []
afterEach(() => { offs.splice(0).forEach((f) => f()); vi.unstubAllGlobals(); vi.useRealTimers() })

function stream() {
  const s = { open: true, close: vi.fn(() => { s.open = false }), reopen: vi.fn(() => { s.open = true }) }
  offs.push(registerStream({ close: s.close, open: s.reopen }))
  return s
}

describe('quiet streams', () => {
  it('closes every stream until the last hold ends, and opens each once', () => {
    const a = stream(), b = stream()
    const first = holdStreams(), second = holdStreams()
    expect(a.open || b.open).toBe(false)
    expect(quiet()).toBe(true)
    first(); first()
    expect(a.reopen).not.toHaveBeenCalled()
    second()
    expect(quiet()).toBe(false)
    expect(a.reopen).toHaveBeenCalledTimes(1)
    expect(b.reopen).toHaveBeenCalledTimes(1)
  })

  it('prints with the streams closed, and opens them when the print ends', () => {
    vi.useFakeTimers()
    const s = stream()
    let openWhilePrinting: boolean | null = null
    vi.stubGlobal('print', vi.fn(() => { openWhilePrinting = s.open }))
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => { f(0); return 0 })
    printList()
    expect(openWhilePrinting).toBe(false)
    expect(s.open).toBe(false)
    window.dispatchEvent(new Event('afterprint'))
    expect(s.open).toBe(true)
    vi.advanceTimersByTime(PRINT_QUIET_MS)
    expect(s.reopen).toHaveBeenCalledTimes(1)
  })

  it('opens the streams after a while when the browser never says the print ended', () => {
    vi.useFakeTimers()
    const s = stream()
    vi.stubGlobal('print', vi.fn())
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => { f(0); return 0 })
    printList()
    expect(s.open).toBe(false)
    vi.advanceTimersByTime(PRINT_QUIET_MS)
    expect(s.open).toBe(true)
  })
})
