// Several time blocks for one task (OpenSpec change task-time-blocks): the block at
// the task's due time and estimate, plus `task.time_blocks`. Every write keeps the
// latest block as the due and the others, in time order, as the list (design D2),
// so lists, reminders and integrations read a sensible do-on date unchanged.
// It imports no calendar code: the completion path (ops.ts) loads it with the app, so
// the helpers that change blocks live in timeBlockEdits.ts, loaded with the calendar and panel.
import { dueToInstant } from './dates'
import type { Task, TimeBlock } from './types'

/** The most blocks a task holds: the due block and MAX_TIME_BLOCKS listed ones (sync.MaxTimeBlocks). */
export const MAX_TIME_BLOCKS = 20
/** The longest block, one day (sync.MaxBlockMinutes). */
export const MAX_BLOCK_MINUTES = 1440

type Blocked = Pick<Task, 'due' | 'estimate_minutes'> & { time_blocks?: TimeBlock[] | null }

/** The id of a listed block on the grid: `tb:<task id>:<index in time_blocks>` (design D4). */
export const timeBlockId = (taskId: string, index: number): string => `tb:${taskId}:${index}`
export const isTimeBlockId = (id: string): boolean => id.startsWith('tb:')
/** The task and the list index a grid id stands for, or null for any other id. */
export function parseTimeBlockId(id: string): { taskId: string; index: number } | null {
  if (!isTimeBlockId(id)) return null
  const at = id.lastIndexOf(':')
  const index = Number(id.slice(at + 1))
  return at > 3 && Number.isInteger(index) ? { taskId: id.slice(3, at), index } : null
}
/** The task id behind a grid id: a listed block's task, or the id itself. */
export const blockTaskId = (id: string): string => parseTimeBlockId(id)?.taskId ?? id

/** The listed blocks of a task, those that are valid, never null. */
export function timeBlocks(task: { time_blocks?: TimeBlock[] | null }): TimeBlock[] {
  return Array.isArray(task.time_blocks) ? task.time_blocks.filter((b) => b && parseTime(b.time) !== null && b.minutes > 0) : []
}

/** The task's block at its due, or null without a due time. */
export function dueBlock(task: Blocked): TimeBlock | null {
  if (!task.due?.time || parseTime(task.due.time) === null) return null
  return { date: task.due.date, time: task.due.time, minutes: task.estimate_minutes && task.estimate_minutes > 0 ? task.estimate_minutes : DEFAULT_BLOCK_MINUTES }
}

export const sameBlock = (a: TimeBlock, b: TimeBlock) => a.date === b.date && a.time === b.time && a.minutes === b.minutes
const startKey = (b: TimeBlock) => `${b.date}T${b.time}`
export const byStart = (a: TimeBlock, b: TimeBlock) => startKey(a).localeCompare(startKey(b)) || a.minutes - b.minutes

/**
 * Every block of a task in time order, the due block included and an entry identical to
 * it drawn once; `index` is the entry's place in `time_blocks`, -1 for the due block.
 */
export function allBlocks(task: Blocked): (TimeBlock & { index: number })[] {
  const due = dueBlock(task)
  const listed = timeBlocks(task).map((b, index) => ({ ...b, index }))
  const out = due ? [{ ...due, index: -1 }, ...listed.filter((b) => !sameBlock(b, due))] : listed
  return out.sort(byStart)
}

/** Whether a task shows several blocks. */
export const hasTimeBlocks = (task: Blocked): boolean => !!task.due?.time && timeBlocks(task).length > 0

/** Completing (design D5): the listed blocks that have started by `now` stay, the others go; null when nothing changes. */
export function blocksLeftAtCompletion(task: { time_blocks?: TimeBlock[] | null }, now: number): TimeBlock[] | null {
  const listed = timeBlocks(task)
  const kept = listed.filter((b) => dueToInstant({ date: b.date, time: b.time }) <= now)
  return kept.length === listed.length && listed.length === (task.time_blocks?.length ?? 0) ? null : kept
}

/** The planned minutes of a task: every block's length when it has several, else its estimate. */
export function plannedMinutes(task: Blocked): number | null {
  if (!hasTimeBlocks(task)) return task.estimate_minutes
  return allBlocks(task).reduce((sum, b) => sum + b.minutes, 0)
}

/** The length of an unestimated block (calendar DEFAULT_BLOCK_MINUTES). */
const DEFAULT_BLOCK_MINUTES = 30
export const parseTime = (time: string | undefined | null): number | null => {
  const m = time ? /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time) : null
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}
