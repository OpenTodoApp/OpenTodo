// A horizontal swipe across the phone's three-day Week grid moves the days like the
// chevrons (OpenSpec time-blocking "Planning list and phone agenda", GitHub issue #2724).
// Touch events only; a mostly vertical move is a scroll, and `blocked` (a drag or a
// placement) never swipes.
import { useRef, type TouchEvent } from 'react'

/** The horizontal travel that counts as a swipe. */
export const SWIPE_PX = 60

/** Touch handlers for the grid's scroller, or none while `enabled` is false. */
export function useSwipeDays(enabled: boolean, blocked: boolean, step: (dir: 1 | -1) => void) {
  const from = useRef<{ x: number; y: number } | null>(null)
  if (!enabled) return {}
  return {
    onTouchStart: (e: TouchEvent) => { from.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null },
    onTouchEnd: (e: TouchEvent) => {
      const start = from.current
      from.current = null
      const touch = e.changedTouches[0]
      if (!start || !touch || blocked) return
      const dx = touch.clientX - start.x, dy = touch.clientY - start.y
      if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > 2 * Math.abs(dy)) step(dx < 0 ? 1 : -1)
    },
  }
}
