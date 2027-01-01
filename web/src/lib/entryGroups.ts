// The Time entries panel of Statistics grouped by task or by top-level task (#4244):
// one row per task with the period's minutes and entry count, most time first.
import type { ListedEntry } from './dashboard'
import type { Task } from './types'

export type EntryGrouping = 'entry' | 'task' | 'parent'

export interface EntryGroup {
  /** The task the row opens: the entry's task, or its top-level ancestor. */
  taskId: string
  minutes: number
  entries: number
  /** The row holds time of the task's subtasks too (parent grouping only). */
  subtasks: boolean
}

/** The top-level task above `id` among those known, `id` itself when it has no known parent. */
function topOf(id: string, tasks: ReadonlyMap<string, Pick<Task, 'parent_id'>>): string {
  let at = id
  for (let depth = 0; depth < 64; depth++) {
    const parent = tasks.get(at)?.parent_id
    if (!parent || !tasks.has(parent)) return at
    at = parent
  }
  return at
}

export function groupEntries(entries: readonly ListedEntry[], tasks: ReadonlyMap<string, Pick<Task, 'parent_id'>>, by: Exclude<EntryGrouping, 'entry'>): EntryGroup[] {
  const groups = new Map<string, EntryGroup>()
  for (const { entry, minutes } of entries) {
    const id = by === 'parent' ? topOf(entry.task_id, tasks) : entry.task_id
    const g = groups.get(id) ?? { taskId: id, minutes: 0, entries: 0, subtasks: false }
    g.minutes += minutes
    g.entries += 1
    if (id !== entry.task_id) g.subtasks = true
    groups.set(id, g)
  }
  return [...groups.values()].sort((a, b) => b.minutes - a.minutes || a.taskId.localeCompare(b.taskId))
}
