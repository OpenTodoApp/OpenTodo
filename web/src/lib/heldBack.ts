// Subtasks follow their parent out of Anytime (OpenSpec changes anytime-follows-parent,
// anytime-follows-dated-parent): a subtask leaves Anytime while a task above it is open
// and out of Anytime itself, by a do-on date, deadline, start or time sector, or blocked.
// Derived from synced rows, never written, so every device agrees once it has synced.
// The Go twin is internal/inbox (HeldBack); both run web/src/lib/heldBack.vectors.json.
import { perList } from './taskDelta'
import type { Task } from './types'

export type Above = Pick<Task, 'id' | 'parent_id' | 'due' | 'deadline' | 'start' | 'completed_at' | 'deleted_at'> & { sector?: string }

/** Planned (a do-on date, deadline, start or time sector) or blocked: the task's subtasks follow it out of Anytime. */
export function holdsBack(task: Above, blocked: boolean): boolean {
  return !!task.due || !!(task.deadline ?? null) || (task.start ?? null) !== null || !!task.sector || blocked
}

/**
 * A task with an open parent, or an open task higher up, that is planned or blocked.
 * `taskOf` reads any task of the snapshot; `blocked` says whether one waits for an open task.
 */
export function heldBack(task: Pick<Task, 'parent_id'>, taskOf: (id: string) => Above | undefined, blocked: (id: string) => boolean): boolean {
  const seen = new Set<string>()
  for (let id = task.parent_id ?? null; id && !seen.has(id); ) {
    seen.add(id)
    const above = taskOf(id)
    if (!above) return false
    if (!above.completed_at && !above.deleted_at && holdsBack(above, blocked(id))) return true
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
