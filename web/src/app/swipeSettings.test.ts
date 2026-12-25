// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import { beginSwipe } from './rowSwipe'
import { customSwipes, defaults, primaryChoice, setSlot } from './swipeSettings'

it('allows an empty direction and swaps a selected action without duplicates', () => {
  expect(customSwipes(defaults)).toBe(false)
  expect(setSlot(['schedule'], 0, '')).toEqual([])
  expect(setSlot(['today', 'complete'], 1, 'today')).toEqual(['complete', 'today'])
  expect(customSwipes({ left: [], right: ['complete'] })).toBe(true)
})

it('only opens a tray on a short release and never on cancellation', () => {
  const onTray = vi.fn()
  const onEnd = vi.fn()
  const gesture = (dx: number, end: string) => {
    beginSwipe({ pointerType: 'touch', pointerId: 1, clientX: 160, clientY: 10 },
      { onLock: vi.fn(), onMove: vi.fn(), onEnd, tray: () => true, onTray })
    window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: 160 + dx, clientY: 10 }))
    window.dispatchEvent(new PointerEvent(end, { pointerId: 1 }))
  }
  gesture(-60, 'pointerup')
  expect(onTray).toHaveBeenCalledWith('left')
  gesture(110, 'pointerup')
  expect(onEnd).toHaveBeenLastCalledWith('right')
  gesture(110, 'pointercancel')
  expect(onEnd).toHaveBeenLastCalledWith(null)
  expect(onTray).toHaveBeenCalledTimes(1)
})

it('does not turn a secondary delete into a full swipe when edit is unavailable', () => {
  expect(primaryChoice(['edit-title', 'delete'], false)).toBeUndefined()
  expect(primaryChoice(['edit-title', 'delete'], true)).toBe('edit-title')
})
