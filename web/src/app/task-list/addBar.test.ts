// @vitest-environment happy-dom
// The add bar (OpenSpec changes bottom-bar, add-bar-on-top): panels opened from it are placed against
// the bar, and a new row in a bar page glows instead of a toast.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { barOf } from '../../ui/overlay/anchored'
import { announceIfOutOfSight } from './announceAdded'

function barPage() {
  document.body.innerHTML = `<div data-list-room><div class="add-bar" data-add-bar><form class="quick-add-surface"><button id="b">Date</button></form></div>
    <ul><li data-task-id="t1">New</li></ul></div>`
}

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); vi.useRealTimers() })

describe('the add bar', () => {
  it('places a panel opened from inside the bar against the bar surface', () => {
    barPage()
    expect(barOf(document.getElementById('b')!)).toBe(document.querySelector('.quick-add-surface'))
    expect(barOf(document.querySelector('li')!)).toBeNull()
  })

  it('makes a new row glow instead of announcing it', async () => {
    vi.useFakeTimers()
    barPage()
    const select = vi.fn()
    const announced = await announceIfOutOfSight('t1', { list: 'Today', select, inSight: () => true })
    const row = document.querySelector('li')!
    expect(announced).toBe(false)
    expect(row.hasAttribute('data-just-added')).toBe(true)
    vi.advanceTimersByTime(2500)
    expect(row.hasAttribute('data-just-added')).toBe(false)
  })
})
