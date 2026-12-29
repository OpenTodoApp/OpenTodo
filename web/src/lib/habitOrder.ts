// A person's own order of habits within a part of the day (OpenSpec change
// habit-own-order, design D1, D2): one personal order list on the settings row,
// `user_prefs.habits_manual_order`. Within a part, the habits placed by hand come
// first in the stored order, then the rest by Remind me time and title, as before.
// A move writes one undoable op on the settings row, applied locally first, so it
// works offline and converges as one last-writer-wins value; no habit row changes.
// The order itself is here, light enough for Today's first load; a move is in habitOrderMove.ts.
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
  const rank = new Map<string, number>()
  if (Array.isArray(stored)) for (const id of stored) if (typeof id === 'string' && !rank.has(id)) rank.set(id, rank.size)
  return rank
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

