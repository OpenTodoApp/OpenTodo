// A native list's drag (native-list-reorder): the row dropped between its new neighbours,
// written into the list's own order as the web list's drop writes it. Upcoming moves the day
// order it shares with Today, a label its own order, the Inbox and a project the task
// positions. Its own chunk, loaded by the `reorder` intent.
import { dayDropUndoable, moveTaskByUndoable, moveTasksUndoable, moveTaskUndoable, type UndoableResult } from './undoActions'
import { dropInDay, dropInViewGroup, moveInViewOrder, stepInViewOrder, type DayDrop, type OrderHost } from './viewOrderMove'
import { dayOrderMovable, isTodayProjectGroup, type ListGroup, type ListRow } from './listGroups'
import { placedPart } from './dayParts'
import type { TaskTarget } from './move'
import { t } from './i18n'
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

/** Where a native list's row was dropped in another section (native-list-move): that section, and the rows now above and below it there. */
export interface AcrossDrop {
  id: string
  section: string
  above?: string
  below?: string
}

/** The row that stands for `id` in a group's day order: a subtask's top-level task. */
function rootRow(rows: readonly ListRow[], id: string): ListRow | undefined {
  let i = rows.findIndex((r) => r.task.id === id)
  if (i < 0) return undefined
  while (i > 0 && rows[i].depth > 0) i--
  return rows[i]
}

/**
 * A drop in another group of Today's or Upcoming's day order (native-list-move): the line's
 * place, and the day or part of that group, as the web list's drop line writes them
 * (day-manual-order D2, upcoming-drag). Undefined when the row did not change group (the
 * plain reorder applies); null when the drop is refused (a timed task into Any time, a group
 * that writes nothing, a task the person may not change).
 */
export async function dropInDayGroup(host: OrderHost, order: readonly Task[], groups: readonly ListGroup[], parts: boolean, drop: AcrossDrop): Promise<UndoableResult | null | undefined> {
  const origin = groups.find((g) => g.daySlot && g.rows.some((r) => r.task.id === drop.id && dayOrderMovable(r)))
  const group = groups.find((g) => g.key === drop.section && g.daySlot)
  if (!origin?.daySlot || !group?.daySlot) return null
  // A day of Upcoming with its parts in it: a line beside a task of another part writes that part too.
  if (origin === group && !group.daySlot.byPart) return undefined
  const task = origin.rows.find((r) => r.task.id === drop.id)!.task
  if (task.completed_at) return null
  const from = origin.daySlot, to = group.daySlot
  if (to.late || (to.date === undefined && to.part === undefined && !from.late)) return null
  const above = drop.above ? rootRow(group.rows, drop.above) : undefined
  const below = !above && drop.below ? rootRow(group.rows, drop.below) : undefined
  const anchor = above ?? below
  if (anchor && (!dayOrderMovable(anchor) || anchor.task.completed_at || anchor.task.id === task.id)) return null
  // A group with no row to stand beside (a day with only events): the day's write alone.
  if (!anchor) return to.date !== undefined && to.part === undefined && to.date !== from.date ? dayDropUndoable([task.id], to.date) : null
  const day: DayDrop = { kind: 'day', at: above ? { after: anchor.task.id } : { before: anchor.task.id } }
  if (to.date !== undefined && to.date !== from.date) day.date = to.date
  else if (from.late) day.date = from.late
  const part = to.part !== undefined ? to.part : to.byPart ? placedPart(anchor.task) : undefined
  const own = parts ? placedPart(task) : task.evening ? 'evening' : null
  if (part !== undefined && part !== own) day.part = part
  if (day.part === null && parts && task.due?.time) return null
  if (origin === group && day.part === undefined) return undefined
  if (origin !== group && day.date === undefined && day.part === undefined) return null
  return dropInDay(host, order, task.id, day)
}

/**
 * A drop in another project's group of Today grouped by Project (native-list-move,
 * view-project-drops): the task moves to that project and takes the place beside its new
 * neighbours. Undefined when it stays in its own project's group.
 */
export async function dropInProjectGroup(host: OrderHost, order: readonly Task[], groups: readonly ListGroup[], drop: AcrossDrop): Promise<UndoableResult | null | undefined> {
  const origin = groups.find((g) => isTodayProjectGroup(g) && g.rows.some((r) => r.task.id === drop.id && !r.contextual))
  const group = groups.find((g) => g.key === drop.section && isTodayProjectGroup(g))
  if (!origin || !group) return null
  if (origin === group) return undefined
  const row = origin.rows.find((r) => r.task.id === drop.id)!
  const above = drop.above ? rootRow(group.rows, drop.above) : undefined
  const below = !above && drop.below ? rootRow(group.rows, drop.below) : undefined
  const at = above ? { after: above.task.id } : below ? { before: below.task.id } : undefined
  const tasks = row.depth > 0 ? [...order, row.task] : order
  return dropInViewGroup(host, tasks, drop.id, { projectId: group.project ?? null, projectName: group.heading ?? t('Inbox'), ...(at ? { at } : {}) })
}

/**
 * A drop in another section of the Inbox or a project (native-list-move): the task leaves its
 * parent if it had one and goes beside its new top-level neighbour, or last in the section
 * when the section has none. A list sorted otherwise keeps its order, as the web list's drop on a
 * section heading does (android-list-drag): the sort places the task in its new section.
 * Undefined when it stayed in its own section.
 */
export async function dropInSection(task: (id: string) => Task | undefined, section: { id: string | null; name: string }, drop: AcrossDrop): Promise<UndoableResult | null | undefined> {
  const moved = task(drop.id)
  if (!moved) return null
  let root = moved
  for (let i = 0; root.parent_id && i < 100; i++) root = task(root.parent_id) ?? root
  if ((root.section_id ?? null) === section.id) return undefined
  const top = (id?: string) => {
    let x = id ? task(id) : undefined
    for (let i = 0; x?.parent_id && i < 100; i++) x = task(x.parent_id)
    return x && (x.project_id ?? null) === (moved.project_id ?? null) && (x.section_id ?? null) === section.id ? x : undefined
  }
  const above = top(drop.above), below = above ? undefined : top(drop.below)
  const at: TaskTarget['at'] = above ? { after: above.id } : below ? { before: below.id } : 'bottom'
  return moveTaskUndoable(drop.id, { parent_id: null, section_id: section.id, at }, t('Moved to {target}', { target: section.name }))
}

/** Where ticked rows dragged together landed (native-list-select): the ticked tasks in list order, their section, and the unticked rows now above and below them. */
export interface GatherDrop {
  ids: readonly string[]
  section?: string
  above?: string
  below?: string
}

/**
 * Ticked tasks of the Inbox or a project dragged together (native-list-select), as the web list's drag of
 * ticked rows writes it (drag-ticked-together): one move with Undo, in their order, beside the row above them,
 * or before the row below, or last in `section` when it has no row. Tasks that all share the anchor's parent keep
 * it; otherwise they go to the top level beside the anchor's top-level task (a native list has no sideways
 * gesture). Null when the drop writes nothing: an unknown task, tasks of several projects, no place.
 */
export async function gatherInPositions(task: (id: string) => Task | undefined, section: { id: string | null } | undefined, drop: GatherDrop, manual?: () => void): Promise<UndoableResult | null> {
  const moved = drop.ids.map(task)
  if (!moved.length || moved.some((x) => !x)) return null
  const project = moved[0]!.project_id ?? null
  if (moved.some((x) => (x!.project_id ?? null) !== project)) return null
  const ticked = new Set(drop.ids)
  const root = (x: Task) => {
    let r = x
    for (let i = 0; r.parent_id && i < 100; i++) r = task(r.parent_id) ?? r
    return r
  }
  const anchorOf = (id?: string) => {
    const x = id && !ticked.has(id) ? task(id) : undefined
    return x && (x.project_id ?? null) === project ? x : undefined
  }
  const above = anchorOf(drop.above), below = above ? undefined : anchorOf(drop.below)
  const anchor = above ?? below
  let target: TaskTarget
  if (anchor) {
    const parent = anchor.parent_id ?? null
    const keep = parent !== null && moved.every((x) => (x!.parent_id ?? null) === parent)
    const beside = keep ? anchor : root(anchor)
    const at = above ? { after: beside.id } : { before: beside.id }
    target = keep ? { parent_id: parent, at } : { parent_id: null, section_id: beside.section_id ?? null, at }
  } else if (section) {
    target = { parent_id: null, section_id: section.id, at: 'bottom' }
  } else return null
  manual?.()
  return moveTasksUndoable(drop.ids, target)
}

/**
 * Ticked tasks of Upcoming dragged together into a day (native-list-select), as the web list's drop of ticked
 * rows on a day: each moves to that day, keeping its time, in one step with Undo. Null when the section is no
 * day, or every task is already on it.
 */
export async function gatherInDay(groups: readonly ListGroup[], drop: GatherDrop): Promise<UndoableResult | null> {
  const group = groups.find((g) => g.key === drop.section)
  const date = group?.daySlot?.date
  if (date === undefined || group?.daySlot?.late) return null
  const r = await dayDropUndoable(drop.ids, date)
  return r.entry ? r : null
}
