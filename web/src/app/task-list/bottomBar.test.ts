// @vitest-environment happy-dom
// The add bar at the bottom (OpenSpec change bottom-bar): panels opened from it are placed against
// the bar, rows are kept above it, and a new row in a bar page glows instead of a toast.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { barOf } from '../../ui/overlay/anchored'
import { floatingTop } from './revealRow'
import { announceIfOutOfSight } from './announceAdded'

function rect(top: number, height: number) {
  return { top, bottom: top + height, left: 0, right: 100, width: 100, height, x: 0, y: top, toJSON: () => ({}) } as DOMRect
}

function barPage() {
  document.body.innerHTML = `<div data-list-room><ul><li data-task-id="t1">New</li></ul>
    <div data-bottom-bar><div class="bottom-bar-inner"><form class="quick-add-surface"><button id="b">Date</button></form></div></div></div>`
}

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); vi.useRealTimers() })

describe('bottom bar', () => {
  it('places a panel opened from inside the bar against the bar surface', () => {
    barPage()
    expect(barOf(document.getElementById('b')!)).toBe(document.querySelector('.quick-add-surface'))
    expect(barOf(document.querySelector('li')!)).toBeNull()
  })

  it('keeps rows above the bar', () => {
    barPage()
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('bottom-bar-inner') ? rect(700, 56) : rect(0, 0)
    })
    expect(floatingTop(800)).toBe(700)
  })

  it('makes a new row glow instead of announcing it', async () => {
    vi.useFakeTimers()
    barPage()
    const select = vi.fn()
    const announced = await announceIfOutOfSight('t1', { list: 'Today', select, inSight: () => true })
    const row = document.querySelector('li')!
    expect(announced).toBe(false)
    expect(row.hasAttribute('data-just-added')).toBe(true)
    vi.advanceTimersByTime(2000)
    expect(row.hasAttribute('data-just-added')).toBe(false)
  })
})
