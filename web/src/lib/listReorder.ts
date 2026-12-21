// A native list's drag (native-list-reorder): the row dropped between its new neighbours,
// written into the list's own order as the web list's drop writes it. Upcoming moves the day
// order it shares with Today, a label its own order, the Inbox and a project the task
// positions. Its own chunk, loaded by the `reorder` intent.
import { moveTaskByUndoable, moveTaskUndoable, type UndoableResult } from './undoActions'
import { moveInViewOrder, stepInViewOrder, type OrderHost } from './viewOrderMove'
import type { ViewPlacement } from './viewOrder'
import type { Task } from './types'
import { USER_PREFS_ID } from './userPrefs'

export type ReorderList =
  /** Upcoming, or Today (`page`): the tasks the day order places, in their order; `siblings` the ones a step moves among (Move up, Move down). */
  | { kind: 'upcoming'; page?: 'today' | 'upcoming'; order: readonly Task[]; siblings?: (id: string) => readonly Task[] }
  /** A label page: the tasks it shows; `siblings` those of the task's group. */
  | { kind: 'label'; id: string; tasks: readonly Task[]; siblings?: (id: string) => readonly Task[] }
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
    const host = hostOf(list)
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

function hostOf(list: Exclude<ReorderList, { kind: 'positions' }>): OrderHost {
  return list.kind === 'upcoming' ? { entity: 'user_prefs', id: USER_PREFS_ID, page: list.page ?? 'upcoming' } : { entity: 'label', id: list.id }
}

/**
 * Move up (-1) or Move down (1) within the task's section (native-row-menu), as the web row
 * menu's Reorder writes it: the day order or a label's order among the task's siblings, or the
 * task positions (manual order switched on first). Null at the section's edge.
 */
export async function stepInList(list: ReorderList, id: string, step: -1 | 1): Promise<UndoableResult | null> {
  if (list.kind === 'positions') {
    if (!list.task(id)) return null
    list.manual?.()
    return moveTaskByUndoable(id, step)
  }
  const tasks = list.kind === 'upcoming' ? list.order : list.tasks
  const siblings = list.siblings?.(id) ?? []
  if (!tasks.some((x) => x.id === id) || !siblings.some((x) => x.id === id)) return null
  return stepInViewOrder(hostOf(list), tasks, siblings, id, step)
}
