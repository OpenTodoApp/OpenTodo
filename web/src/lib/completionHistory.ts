// A repeating task's completions (OpenSpec change completion-history): when its
// occurrences were completed, newest first, from the occurrence records of its whole
// lineage on this device (a series split from an occurrence keeps its earlier ones).
// A skipped occurrence is not a completion; a habit has its own page.
import { useLiveQuery } from 'dexie-react-hooks'
import { lineageRows } from './lineageRows'
import type { Task } from './types'

/** The completion times (Unix ms) of the records among `rows`, newest first. */
export function completionTimes(rows: readonly Task[]): number[] {
  return rows
    .filter((tk) => tk.series_id != null && tk.completed_at != null && !tk.skipped && !tk.deleted_at)
    .map((tk) => tk.completed_at as number)
    .sort((a, b) => b - a)
}

/** Whether a task shows its completions: a live series that is not a habit. */
export function hasCompletionHistory(task: Pick<Task, 'recurrence' | 'series_id' | 'habit' | 'deleted_at'>): boolean {
  return !!task.recurrence && !task.series_id && !task.habit && !task.deleted_at
}

/** The completion times of `task`'s occurrences, newest first; [] for a task without them. */
export function useCompletionTimes(task: Task): number[] {
  const show = hasCompletionHistory(task)
  return useLiveQuery(async () => (show ? completionTimes(await lineageRows(task.id)) : []), [task.id, show], [])
}
