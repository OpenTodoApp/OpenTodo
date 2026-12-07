// Tap to place from the planning list (OpenSpec plan-list-tap-to-place D1, D3–D5). Where
// the list and the grid share a phone screen, a tap on a list task starts the usual
// placement, a tap on an empty time places the task there, and this bar names the task
// with Cancel; the list stays in its half throughout (phone-split-planning D3). From
// 900 px nothing here runs.
import { useEffect, useRef, useState, type RefObject } from 'react'
import { t } from '../../lib/i18n'
import { Button, useMediaQuery } from '../../ui'
import { SPLIT_QUERY } from '../panel'
import { isEmptyPlace } from './addHere'

/** Whether a tap on a list task places it, and the list shares the page with the grid: below 900 px in a view that shows times. */
export function useTapToPlace(gridShown: boolean): boolean {
  const beside = useMediaQuery(SPLIT_QUERY)
  return !beside && gridShown
}

/**
 * The tap placement of a calendar view: `start(id)` begins the usual placement and says
 * whether it did; then taps on a day place the task (D3) while the list stays in its half.
 */
export function useTapPlace(gridShown: boolean, placing: boolean, start: (id: string) => boolean, place: (date: string, at: number) => void) {
  const enabled = useTapToPlace(gridShown)
  const [tapping, setTapping] = useState(false)
  return {
    tapping: tapping && placing,
    end: () => setTapping(false),
    onTap: enabled ? (id: string) => { if (start(id)) setTapping(true) } : undefined,
    onTapTime: tapping && placing ? place : undefined,
  }
}

/** The list task a placement started from: where focus goes back to after it (GitHub issue 352). */
export interface PlaceFrom { id: string; next: string | null; placed: boolean; tap?: boolean }

/**
 * When a placement from the planning list ends, focus goes back to the list: to the next
 * task after it was placed, to the same one after Escape or Cancel; a tap placement also
 * ends its bar.
 */
export function usePlacementReturn(placing: unknown, placeFrom: RefObject<PlaceFrom | null>, scroller: RefObject<HTMLElement | null>, endTap: () => void) {
  const end = useRef(endTap)
  end.current = endTap
  useEffect(() => {
    const from = placeFrom.current
    if (placing || !from) return
    placeFrom.current = null
    if (from.tap) end.current()
    const list = document.querySelector('[data-panel-frame="calendar-plan"]')
    const item = (id: string | null) => (id ? list?.querySelector<HTMLElement>(`[data-tray-task="${id}"]`) : null)
    const back = (from.placed ? item(from.next) ?? item(from.id) : item(from.id)) ?? list?.querySelector<HTMLElement>('[data-tray-task]') ?? scroller.current
    back?.focus({ preventScroll: true })
  }, [placing, placeFrom, scroller])
}

/**
 * Where a tap on a day column places the task: the quarter hour under an empty place,
 * the ghost's own start on the ghost, and nowhere on a block, an event or a control.
 */
export function tapTarget(target: EventTarget | null, root: Element, at: () => number, ghostStart: number | null): number | null {
  if (target instanceof Element && ghostStart !== null && target.closest('[data-cal-id="placement-ghost"]')) return ghostStart
  return isEmptyPlace(target, root) ? at() : null
}

/** The bar at the bottom of the calendar while a tapped task waits for its time (D4); below 768 px it sits above the Add button. */
export function TapPlaceBar({ title, onCancel }: { title: string; onCancel: () => void }) {
  const cancel = useRef<HTMLButtonElement>(null)
  useEffect(() => { cancel.current?.focus({ preventScroll: true }) }, [])
  return (
    <div className="flex items-center gap-3 border-t border-default bg-surface px-4 py-2 max-md:mb-[var(--add-room,0px)]" data-tap-place>
      <p role="status" className="min-w-0 flex-1 truncate text-body">{t('Tap a time to plan {title}', { title: title || t('Untitled') })}</p>
      <Button ref={cancel} variant="secondary" size="sm" onClick={onCancel}>{t('Cancel')}</Button>
    </div>
  )
}
