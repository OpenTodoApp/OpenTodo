// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { afterTap } from './afterTap'

const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)))

describe('afterTap (a comment\'s More on a phone)', () => {
  it('runs at once when no press started the blur (keyboard)', () => {
    const fn = vi.fn()
    afterTap(fn)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('a press long ago does not hold a blur, even after the wall clock went back', () => {
    vi.useFakeTimers({ toFake: ['Date', 'performance'] })
    document.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    vi.advanceTimersByTime(5000)
    vi.setSystemTime(Date.now() - 60_000)
    const fn = vi.fn()
    afterTap(fn)
    expect(fn).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  it('after a press, waits for the click, then runs once', async () => {
    document.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    const fn = vi.fn()
    afterTap(fn)
    await frame()
    expect(fn).not.toHaveBeenCalled()
    window.dispatchEvent(new Event('click'))
    await frame()
    expect(fn).toHaveBeenCalledTimes(1)
    window.dispatchEvent(new Event('click'))
    await frame()
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('after a press with no click, runs after at most 600 ms', async () => {
    // The 600 ms on a fake clock: not before it, and right after it.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    document.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    const fn = vi.fn()
    afterTap(fn)
    vi.advanceTimersByTime(599)
    await frame()
    expect(fn).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    await frame()
    expect(fn).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })
})
