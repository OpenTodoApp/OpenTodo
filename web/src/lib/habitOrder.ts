// A person's own order of habits within a part of the day (OpenSpec change
// habit-own-order, design D1, D2): one personal order list on the settings row,
// `user_prefs.habits_manual_order`. Within a part, the habits placed by hand come
// first in the stored order, then the rest by Remind me time and title, as before.
// A move writes one undoable op on the settings row, applied locally first, so it
// works offline and converges as one last-writer-wins value; no habit row changes.
import { t } from './i18n'
import { applyBatch } from './undo'
import { USER_PREFS_ID } from './userPrefs'
import { MAX_VIEW_ORDER, orderRank } from './viewOrder'
import type { Task } from './types'

export type HabitPart = 'morning' | 'afternoon' | 'evening' | 'any'

/** The part of the day a habit is listed under. */
export function habitPart(task: Pick<Task, 'evening' | 'day_part'>): HabitPart {
  if (task.evening) return 'evening'
  if (task.day_part === 'morning' || task.day_part === 'afternoon') return task.day_part
  return 'any'
}

/** The parts in the order the screen lists them. */
export const HABIT_PARTS: readonly HabitPart[] = ['morning', 'afternoon', 'evening', 'any']

/** Each placed habit's rank, from the stored list; anything malformed places nothing. */
export function habitRank(stored: unknown): Map<string, number> {
  return orderRank(stored)
}

type Ordered = Pick<Task, 'id' | 'title' | 'due'>

/** Within one part: placed habits by rank, then the rest by time of day, title and id. */
export function compareHabitsIn(rank: ReadonlyMap<string, number>): (a: Ordered, b: Ordered) => number {
  return (a, b) => {
    const ra = rank.get(a.id)
    const rb = rank.get(b.id)
    if (ra !== undefined || rb !== undefined) {
      if (ra === undefined) return 1
      if (rb === undefined) return -1
      if (ra !== rb) return ra - rb
    }
    const ta = a.due?.time ?? '99:99'
    const tb = b.due?.time ?? '99:99'
    return ta < tb ? -1 : ta > tb ? 1 : a.title.localeCompare(b.title) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  }
}

/** Part of the day first, then the person's order within it (Today's pills). */
export function compareHabits(rank: ReadonlyMap<string, number>): (a: Ordered & Pick<Task, 'evening' | 'day_part'>, b: Ordered & Pick<Task, 'evening' | 'day_part'>) => number {
  const within = compareHabitsIn(rank)
  return (a, b) => HABIT_PARTS.indexOf(habitPart(a)) - HABIT_PARTS.indexOf(habitPart(b)) || within(a, b)
}

/**
 * The stored list after moving `id` to `to` (an index in `part`, the part's ids as shown)
 * (D2): the part's ids from the top down to the moved one, or to the last one placed before,
 * in their new order, then the other parts' placed ids as they were. Ids that are not in
 * `known` (deleted or unknown habits) are dropped. Null when nothing moves.
 */
export function planHabitOrder(stored: unknown, part: readonly string[], id: string, to: number, known: ReadonlySet<string>): string[] | null {
  const from = part.indexOf(id)
  if (from < 0 || to < 0 || to >= part.length || to === from) return null
  const seq = part.filter((x) => x !== id)
  seq.splice(to, 0, id)
  const rank = habitRank(stored)
  let end = to
  seq.forEach((x, i) => { if (rank.has(x) && i > end) end = i })
  const placed = seq.slice(0, end + 1)
  const inPart = new Set(part)
  const others = [...rank.keys()].filter((x) => !inPart.has(x) && known.has(x))
  return [...placed, ...others].slice(0, MAX_VIEW_ORDER)
}

/** Move a habit one place (`step` -1 up, 1 down) or to an index within its part, as one undoable op. */
export async function moveHabit(stored: unknown, part: readonly string[], id: string, to: number, known: ReadonlySet<string>) {
  const next = planHabitOrder(stored, part, id, to, known)
  if (!next) return null
  const label = t('Order changed')
  const entry = await applyBatch([{ entity: 'user_prefs', entityId: USER_PREFS_ID, patch: { habits_manual_order: next }, base: { habits_manual_order: [] } }], { source: 'action', label })
  return { entry, label }
}
