// Won't do (OpenSpec change wont-do, D1): a task closed without being done is
// completed and skipped, the state a skipped occurrence already has. A skipped
// occurrence record (it has a series) stays out of completed lists; a task
// closed as won't do is listed there, drawn apart, and still never counts as done.
import type { Task } from './types'

/** Closed as Won't do: completed and skipped, and not an occurrence record of a series. */
export const isWontDo = (task: Pick<Task, 'completed_at' | 'skipped' | 'series_id'>): boolean =>
  !!task.completed_at && !!task.skipped && !task.series_id

/** Listed among completed tasks: done, or closed as Won't do (never a skipped occurrence). */
export const listedClosed = (task: Pick<Task, 'completed_at' | 'skipped' | 'series_id'>): boolean =>
  !!task.completed_at && (!task.skipped || isWontDo(task))
