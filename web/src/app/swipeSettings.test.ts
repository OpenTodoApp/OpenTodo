// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import { beginSwipe } from './rowSwipe'
import { customSwipes, defaults, primaryChoice, swipeChoices, swipeName } from './swipeSettings'
import { setSlot } from './SwipeSettingsRows'

it('offers a label for each choice and only renames Complete when the task is done', () => {
  expect(swipeChoices.map((action) => swipeName(action))).toEqual([
    'Complete', 'Schedule', 'Today', 'Tomorrow', 'Next week', 'Edit', 'Priority', 'Move to project', 'Labels', 'Duplicate', 'Delete',
  ])
  expect(swipeName('complete', true)).toBe('Reopen')
  expect(swipeName('schedule', true)).toBe('Schedule')
})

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

it('never runs Delete on release or promotes the action after it', () => {
  expect(primaryChoice(['delete'], true)).toBeUndefined()
  expect(primaryChoice(['delete', 'tomorrow', 'labels'], true)).toBeUndefined()
})

it('does not turn a secondary delete into a full swipe when edit is unavailable', () => {
  expect(primaryChoice(['edit-title', 'delete'], false)).toBeUndefined()
  expect(primaryChoice(['edit-title', 'delete'], true)).toBe('edit-title')
})
