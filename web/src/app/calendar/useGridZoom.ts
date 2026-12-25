// Zoom the Day and Week grid (OpenSpec change grid-zoom): Ctrl or ⌘ with the wheel
// (a trackpad pinch arrives as that), Safari's pinch gesture and a two-finger pinch
// on a touch screen make an hour taller or shorter while the time under the pointer
// or between the fingers stays in place. The height is this device's (grid prefs),
// saved once the gesture rests; nothing is synced.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { MAX_HOUR_PX, MIN_HOUR_PX, type GridPrefs } from '../../lib/calendar'
import { saveGridPrefs } from '../../lib/localData'
import { readGridPrefs } from '../../lib/liveData'
import { zoomHour } from './grid'

/** How long the height rests before it is saved (D3). */
const SAVE_AFTER_MS = 400
/** Wheel pixels for a factor of e: one notch of a mouse wheel (±100, held to ±60) is about ×1.6. */
const WHEEL_SCALE = 120

interface Anchor { minute: number; y: number; top: number }
/** Safari's pinch (`gesturechange`): not in the DOM typings. */
type GestureLike = Event & { scale: number; clientY: number }

/** Where the grid's minutes start inside the scroller's content: below the day heads. */
function gridTop(el: HTMLElement): number {
  const gutter = el.querySelector<HTMLElement>('[data-hour-gutter]')
  return gutter ? gutter.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop : 0
}

/**
 * The grid's zoom. `grid` is whether the time grid is shown (not the phone's week agenda);
 * when it or `view` changes, or the start hour, the view scrolls to the start hour.
 */
export function useGridZoom(scroller: React.RefObject<HTMLElement | null>, prefs: GridPrefs, grid: boolean, view: string, axisStartMin = 0) {
  const enabled = grid
  const [hour, setHour] = useState(prefs.hourHeight)
  const hourRef = useRef(hour)
  hourRef.current = hour
  const saved = useRef(prefs.hourHeight)
  const anchor = useRef<Anchor | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  // The stored height, when it changes from elsewhere (first load, another tab).
  useEffect(() => {
    if (prefs.hourHeight === saved.current) return
    saved.current = prefs.hourHeight
    setHour(prefs.hourHeight)
  }, [prefs.hourHeight])
  useEffect(() => () => clearTimeout(timer.current), [])

  /** Zoom to `next` px per hour, keeping the minute at `clientY` (else the middle of the view) in place. */
  const zoomTo = useCallback((next: number, clientY?: number) => {
    const el = scroller.current
    const cur = hourRef.current
    if (!el || Math.abs(next - cur) < 0.01) return
    const y = clientY === undefined ? el.clientHeight / 2 : clientY - el.getBoundingClientRect().top
    const top = gridTop(el)
    anchor.current = { minute: ((el.scrollTop + y - top) * 60) / cur, y, top }
    hourRef.current = next
    setHour(next)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      const keep = Math.round(hourRef.current)
      saved.current = keep
      void readGridPrefs().then((p) => saveGridPrefs({ ...p, hourHeight: keep }))
    }, SAVE_AFTER_MS)
  }, [scroller])

  // Start at the grid start hour on the rotated axis; hours before and after stay reachable by scrolling.
  // Only the time grid: the phone agenda is a list of days and starts at its first day.
  useLayoutEffect(() => {
    const startFromTop = Math.max(0, prefs.startHour - axisStartMin / 60)
    if (scroller.current) scroller.current.scrollTop = grid ? Math.max(0, (startFromTop * hourRef.current) - 8) : 0
  }, [prefs.startHour, axisStartMin, grid, view, scroller])

  // After the grid is drawn at the new height: the anchored minute back under the pointer.
  useLayoutEffect(() => {
    const el = scroller.current, a = anchor.current
    if (!el || !a) return
    anchor.current = null
    el.scrollTop = Math.max(0, a.top + (a.minute * hour) / 60 - a.y)
  }, [hour, scroller])

  useEffect(() => {
    const el = scroller.current
    if (!el || !enabled) return
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
      zoomTo(zoomHour(hourRef.current, Math.exp(-Math.max(-60, Math.min(60, dy)) / WHEEL_SCALE)), e.clientY)
    }
    let from = 0
    const gestureStart = (e: Event) => { e.preventDefault(); from = hourRef.current }
    const gestureChange = (e: Event) => { e.preventDefault(); const g = e as GestureLike; zoomTo(zoomHour(from, g.scale), g.clientY) }
    let pinch: { dist: number; hour: number } | null = null
    const spread = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)
    const touchStart = (e: TouchEvent) => { pinch = e.touches.length === 2 ? { dist: spread(e.touches) || 1, hour: hourRef.current } : null }
    const touchMove = (e: TouchEvent) => {
      if (!pinch || e.touches.length !== 2) return
      e.preventDefault()
      zoomTo(zoomHour(pinch.hour, spread(e.touches) / pinch.dist), (e.touches[0].clientY + e.touches[1].clientY) / 2)
    }
    const touchEnd = (e: TouchEvent) => { if (e.touches.length < 2) pinch = null }
    el.addEventListener('wheel', wheel, { passive: false })
    el.addEventListener('gesturestart', gestureStart)
    el.addEventListener('gesturechange', gestureChange)
    el.addEventListener('touchstart', touchStart, { passive: true })
    el.addEventListener('touchmove', touchMove, { passive: false })
    el.addEventListener('touchend', touchEnd)
    el.addEventListener('touchcancel', touchEnd)
    return () => {
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('gesturestart', gestureStart)
      el.removeEventListener('gesturechange', gestureChange)
      el.removeEventListener('touchstart', touchStart)
      el.removeEventListener('touchmove', touchMove)
      el.removeEventListener('touchend', touchEnd)
      el.removeEventListener('touchcancel', touchEnd)
    }
  }, [scroller, enabled, zoomTo])

  return {
    /** The grid's pixels per minute. */
    pxPerMin: hour / 60,
    /** The ⋯ menu's Zoom in and Zoom out, about the middle of the view; null at the bound. */
    zoomIn: hour < MAX_HOUR_PX ? () => zoomTo(zoomHour(hourRef.current, 1.25)) : null,
    zoomOut: hour > MIN_HOUR_PX ? () => zoomTo(zoomHour(hourRef.current, 0.8)) : null,
  }
}
