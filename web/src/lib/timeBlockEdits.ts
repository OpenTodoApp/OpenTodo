// Changing a task's time blocks (OpenSpec change task-time-blocks), kept apart from
// timeBlocks.ts so that only the calendar and the task panel load it.
import { addDaysISO, hhmmOfMinutes, isZoned } from './dates'
import { allBlocks, byStart, parseTime, sameBlock } from './timeBlocks'
import type { Task, TimeBlock } from './types'

type Blocked = Pick<Task, 'due' | 'estimate_minutes'> & { time_blocks?: TimeBlock[] | null }

/** The most blocks a task holds: the due block and MAX_TIME_BLOCKS listed ones (sync.MaxTimeBlocks). */
export const MAX_TIME_BLOCKS = 20
/** The longest block, one day (sync.MaxBlockMinutes). */
export const MAX_BLOCK_MINUTES = 1440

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

/** Whether blocks can be added to a task: open, with a due time, not repeating and not fixed to a zone (task-time-blocks, out of scope). */
export function canAddBlock(task: Pick<Task, 'due' | 'completed_at' | 'deleted_at'> & { recurrence?: unknown; series_id?: string | null }): boolean {
  return !!task.due?.time && !isZoned(task.due) && !task.recurrence && !task.series_id && !task.completed_at && !task.deleted_at
}

/** The patch that stores `blocks` (design D2): the latest as the due and estimate, the others in time order. */
export function blocksPatch(task: Pick<Task, 'due'>, blocks: readonly TimeBlock[]): Pick<Task, 'due' | 'estimate_minutes' | 'time_blocks'> {
  const sorted = dedupe([...blocks].sort(byStart)).slice(-(MAX_TIME_BLOCKS + 1))
  const last = sorted[sorted.length - 1]
  const due = { ...(task.due ?? {}), date: last.date, time: last.time }
  return { due, estimate_minutes: last.minutes, time_blocks: sorted.slice(0, -1).map(({ date, time, minutes }) => ({ date, time, minutes })) }
}

function dedupe(blocks: TimeBlock[]): TimeBlock[] {
  return blocks.filter((b, i) => i === 0 || !sameBlock(b, blocks[i - 1]))
}

/** The blocks with the one at `index` (-1: the due block) replaced, or removed with null. */
function replaced(task: Blocked, index: number, next: TimeBlock | null): TimeBlock[] {
  return allBlocks(task).filter((b) => b.index !== index).map(strip).concat(next ? [next] : [])
}
const strip = ({ date, time, minutes }: TimeBlock): TimeBlock => ({ date, time, minutes })

/** Move one block to a day and start, keeping its length. */
export function moveBlockPatch(task: Blocked, index: number, date: string, start: number) {
  const b = allBlocks(task).find((x) => x.index === index)
  if (!b) return null
  return blocksPatch(task, replaced(task, index, { date, time: formatTime(start), minutes: b.minutes }))
}

/** Give one block a new start and length (and optionally a new day on cross-midnight resize). */
export function resizeBlockPatch(task: Blocked, index: number, start: number, minutes: number, date?: string) {
  const b = allBlocks(task).find((x) => x.index === index)
  if (!b) return null
  return blocksPatch(task, replaced(task, index, { date: date ?? b.date, time: formatTime(start), minutes: clampMinutes(minutes) }))
}

/** Change one block's day, start or length from the panel's fields. */
export function editBlockPatch(task: Blocked, index: number, next: TimeBlock) {
  if (!allBlocks(task).some((x) => x.index === index) || parseTime(next.time) === null) return null
  return blocksPatch(task, replaced(task, index, { ...next, minutes: clampMinutes(next.minutes) }))
}

/** Add a block; refused (null) at the limit. */
export function addBlockPatch(task: Blocked, block: TimeBlock) {
  const all = allBlocks(task)
  if (!all.length || all.length > MAX_TIME_BLOCKS) return null
  return blocksPatch(task, [...all.map(strip), { ...block, minutes: clampMinutes(block.minutes) }])
}

/** The block Add a block adds: the next day after the last block, at its time and length. */
export function nextBlock(task: Blocked): TimeBlock | null {
  const all = allBlocks(task)
  const last = all[all.length - 1]
  return last ? { date: addDaysISO(last.date, 1), time: last.time, minutes: last.minutes } : null
}

/** Remove one block; the last one left stays as the task's single block. */
export function removeBlockPatch(task: Blocked, index: number) {
  const left = replaced(task, index, null)
  return left.length ? blocksPatch(task, left) : null
}

/** A block's start and end on the grid, in minutes of its day (clipped at midnight). */
export function blockSpan(b: TimeBlock): { start: number; end: number } {
  const start = parseTime(b.time) ?? 0
  return { start, end: Math.min(24 * 60, start + b.minutes) }
}

const formatTime = (minutes: number): string => hhmmOfMinutes(Math.max(0, Math.min(24 * 60 - 1, Math.round(minutes))))
const clampMinutes = (n: number) => Math.max(1, Math.min(MAX_BLOCK_MINUTES, Math.round(n)))
