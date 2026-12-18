// A second tap opens a calendar task on a touch screen (GitHub issue #2098): the
// calendar opens a task on a double-click, which a finger never sends. The first
// tap still selects; a second tap on the same task within DOUBLE_TAP_MS opens it,
// the touch twin of the double-click. A mouse or pen click selects, or opens under
// "Click a task to: Open details" (calendar-click-open).
import type { MouseEvent } from 'react'
import { resettable } from '../../lib/moduleState'
import { rowClickMode } from '../../lib/rowClickPref'

/** How close two taps on one task must be to count as a double-tap. */
export const DOUBLE_TAP_MS = 350

let last: { id: string; at: number } | null = null
resettable('calendar-double-tap', () => { last = null })

/** Whether a click came from a finger (a PointerEvent click, or a mouse event a touch fired). */
function byTouch(e: MouseEvent): boolean {
  const n = e.nativeEvent as PointerEvent & { sourceCapabilities?: { firesTouchEvents?: boolean } }
  return n.pointerType === 'touch' || !!n.sourceCapabilities?.firesTouchEvents
}

/**
 * The click of a calendar task: selects it, and on a touch screen opens it when it is
 * the second tap on the same task in a row. `now` is for tests.
 */
export function tapTask(e: MouseEvent, id: string, onSelect: (id: string) => void, onOpen: (id: string) => void, now = performance.now()): void {
  if (!byTouch(e)) { onSelect(id); if (clickOpens(e)) onOpen(id); return }
  if (last && last.id === id && now - last.at <= DOUBLE_TAP_MS) {
    last = null
    onOpen(id)
    return
  }
  last = { id, at: now }
  onSelect(id)
}

/**
 * A click that also opens the task it selects: a mouse, trackpad or pen click under
 * "Click a task to: Open details" (calendar-click-open), as in the lists. Not a finger's
 * tap, nor the second click of a double-click, which opens by itself.
 */
export function clickOpens(e: MouseEvent): boolean {
  return !byTouch(e) && e.detail <= 1 && rowClickMode() === 'open'
}
