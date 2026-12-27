// Subtasks follow their parent in Anytime (OpenSpec change anytime-follows-parent):
// a subtask leaves Anytime while a task above it is open and not available now,
// meaning parked in Someday, starting after today, planned for a time sector that
// has not begun, or blocked. Derived from synced rows, never written, so every
// device agrees once it has synced. The Go twin is internal/inbox (HeldBack); both
// run web/src/lib/heldBack.vectors.json.
import { parseSector, periodRange } from './sectors'
import { perList } from './taskDelta'
import type { Task } from './types'

export type Above = Pick<Task, 'id' | 'parent_id' | 'start' | 'completed_at' | 'deleted_at'> & { sector?: string }

/** A sector whose period begins after today (This week and carried ones have begun). */
export function sectorAhead(sector: string | undefined, today: string): boolean {
  const p = sector ? parseSector(sector) : null
  return !!p && periodRange(p).start > today
}

/** Not available now: in Someday, starting after today, in a time sector still ahead, or blocked. */
export function unavailable(task: Above, today: string, blocked: boolean): boolean {
  const start = task.start ?? null
  return start === 'someday' || (start !== null && start > today) || sectorAhead(task.sector, today) || blocked
}

/**
 * A task with an open parent, or an open task higher up, that is not available now.
 * `taskOf` reads any task of the snapshot; `blocked` says whether one waits for an open task.
 */
export function heldBack(task: Pick<Task, 'parent_id'>, taskOf: (id: string) => Above | undefined, today: string, blocked: (id: string) => boolean): boolean {
  const seen = new Set<string>()
  for (let id = task.parent_id ?? null; id && !seen.has(id); ) {
    seen.add(id)
    const above = taskOf(id)
    if (!above) return false
    if (!above.completed_at && !above.deleted_at && unavailable(above, today, blocked(id))) return true
    id = above.parent_id ?? null
  }
  return false
}

/** The tasks that block a task with subtasks: a change to one can move a whole subtree in or out of Anytime. */
export const parentBlockers = perList<ReadonlySet<string>>((tasks) => {
  const parents = new Set<string>()
  for (const t of tasks) if (t.parent_id) parents.add(t.parent_id)
  const out = new Set<string>()
  for (const t of tasks) if (parents.has(t.id)) for (const b of t.blocked_by ?? []) out.add(b)
  return out
}, () => null)
