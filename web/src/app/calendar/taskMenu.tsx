// A task's right-click menu in the calendar (OpenSpec change calendar-task-menu): the
// same actions menu a list row opens, at the pointer, for a block, a lane row, a span
// bar, a Month row or a Plan row. One handler on the page reads the task under the
// pointer; a projection, an empty place and an event keep their own menus. The menu
// loads on first use, so the calendar's first load carries none of it.
import { Suspense, useCallback, useState, type ReactNode } from 'react'
import { lazy } from '../../lib/lazy'
import { blockTaskId } from '../../lib/timeBlockEdits'
import { fromTouch, nativeMenuWins } from '../task-list/useListBindings'

const BulkActionsMenu = lazy(() => import('../bulk/BulkActions').then((m) => ({ default: m.BulkActionsMenu })))

/** Where a calendar view draws a task: its id is in one of these attributes. */
const TASK = '[data-cal-id],[data-month-task],[data-plan-task]'

/** The task id an element under the pointer stands for, or null. */
export function calendarTaskAt(target: EventTarget | null): string | null {
  const el = target instanceof Element ? target.closest<HTMLElement>(TASK) : null
  if (!el) return null
  const id = el.dataset.calId ?? el.dataset.monthTask ?? el.dataset.planTask ?? null
  // A task's other time block stands for its task (task-time-blocks D4).
  return id && blockTaskId(id)
}

export interface CalendarTaskMenu {
  onContextMenu: (e: React.MouseEvent) => void
  element: ReactNode
}

/**
 * `isTask` says whether an id is one of the view's tasks (not an event, a slot or a
 * projection); `onOpen` is the menu's Open details. A drag in progress keeps the right-click.
 */
export function useCalendarTaskMenu(isTask: (id: string) => boolean, onOpen: (id: string) => void, dragging = false): CalendarTaskMenu {
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null)
  const onContextMenu = useCallback((e: React.MouseEvent) => {
    // A projection, an empty place of the grid or a deadline chip handled it already.
    if (e.defaultPrevented) return
    const id = calendarTaskAt(e.target)
    if (!id || !isTask(id) || nativeMenuWins(e)) return
    e.preventDefault()
    // A touch hold drags or adds in the calendar: its contextmenu is only suppressed.
    if (fromTouch(e) || dragging) return
    setMenu({ id, x: e.clientX, y: e.clientY })
  }, [isTask, dragging])
  const element = menu ? (
    <Suspense fallback={null}>
      <BulkActionsMenu ids={[menu.id]} open onOpenChange={(v) => { if (!v) setMenu(null) }} openDetails={onOpen}
        trigger={<span className="sr-only" />} triggerClassName="sr-only"
        triggerProps={{ style: { /* physical: at the pointer */ position: 'fixed', left: menu.x, top: menu.y } }} />
    </Suspense>
  ) : null
  return { onContextMenu, element }
}
