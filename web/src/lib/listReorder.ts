// A native list's drag (native-list-reorder): the row dropped between its new neighbours,
// written into the list's own order as the web list's drop writes it. Upcoming moves the day
// order it shares with Today, a label its own order, the Inbox and a project the task
// positions. Its own chunk, loaded by the `reorder` intent.
import { moveTaskUndoable, type UndoableResult } from './undoActions'
import { moveInViewOrder, type OrderHost } from './viewOrderMove'
import type { ViewPlacement } from './viewOrder'
import type { Task } from './types'
import { USER_PREFS_ID } from './userPrefs'

export type ReorderList =
  /** Upcoming: the tasks the day order places, in their order. */
  | { kind: 'upcoming'; order: readonly Task[] }
  /** A label page: the tasks it shows. */
  | { kind: 'label'; id: string; tasks: readonly Task[] }
  /** The Inbox or a project: positions; `manual` switches the list to manual order first, as the web drop does. */
  | { kind: 'positions'; task: (id: string) => Task | undefined; manual?: () => void }

/**
 * Places `id` between `above` and `below` (either absent at an end). Null when the drop says
 * nothing this list can write: an unknown task, a neighbour outside the order, or (Inbox and
 * projects) neighbours that are not the task's siblings.
 */
export async function reorderInList(list: ReorderList, id: string, above?: string, below?: string): Promise<UndoableResult | null> {
  const placements: ViewPlacement[] = [...(above ? [{ after: above }] : []), ...(below ? [{ before: below }] : [])]
  if (list.kind !== 'positions') {
    const host: OrderHost = list.kind === 'upcoming' ? { entity: 'user_prefs', id: USER_PREFS_ID, page: 'upcoming' } : { entity: 'label', id: list.id }
    const tasks = list.kind === 'upcoming' ? list.order : list.tasks
    if (!tasks.some((x) => x.id === id)) return null
    // The row above first, as the web drop line under it; the row below when the one above is outside the order.
    for (const at of placements) {
      const anchor = 'after' in at ? at.after : at.before
      if (!tasks.some((x) => x.id === anchor)) continue
      return moveInViewOrder(host, tasks, id, at)
    }
    return null
  }
  const moved = list.task(id)
  if (!moved) return null
  const parent = moved.parent_id ?? null
  // A native list has no sideways gesture: the task keeps its parent and goes beside a sibling.
  for (const at of placements) {
    const anchor = list.task('after' in at ? at.after : at.before)
    if (!anchor || (anchor.parent_id ?? null) !== parent || (anchor.project_id ?? null) !== (moved.project_id ?? null)) continue
    list.manual?.()
    return moveTaskUndoable(id, { parent_id: parent, ...(parent === null ? { section_id: anchor.section_id ?? null } : {}), at })
  }
  return null
}
