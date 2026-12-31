// Drops of a task's time blocks on the Day and Week grids (OpenSpec change
// task-time-blocks, design D3, D6): a listed block moved or resized alone, an
// Alt-drag adding a block, and the due block of a task with several blocks moved
// so that the latest block stays the due (D2). One change with Undo each.
import { allBlocks, hasTimeBlocks } from '../../lib/timeBlocks'
import { addBlockPatch, canAddBlock, moveBlockPatch, parseTimeBlockId, resizeBlockPatch } from '../../lib/timeBlockEdits'
import type { Task } from '../../lib/types'
import type { DropTarget } from '../calendarDrag'
import { act } from '../actionError'
import { calendarEditWithUndo } from '../undoable'

/**
 * Handles a drop that concerns time blocks; false leaves it to the ordinary commit
 * (a plain move or resize of a task with one block, or anything else).
 */
export function commitTimeBlockDrop(id: string, target: DropTarget, copy: boolean, rawMap: ReadonlyMap<string, Task>): boolean {
  const ref = parseTimeBlockId(id)
  const task = rawMap.get(ref?.taskId ?? id)
  if (!task || task.completed_at) return !!ref
  const index = ref ? ref.index : -1
  // A task with one block moves as before; Alt adds only where blocks can be added.
  const adding = copy && target.type === 'slot' && canAddBlock(task)
  if (!ref && !adding && !hasTimeBlocks(task)) return false
  const block = allBlocks(task).find((b) => b.index === index)
  if (!block) return !!ref
  let patch: Partial<Task> | null = null
  if (target.type === 'slot') {
    patch = adding
      ? addBlockPatch(task, { date: target.date, time: hhmm(target.start), minutes: block.minutes })
      : moveBlockPatch(task, index, target.date, target.start)
  } else if (target.type === 'resize') {
    patch = resizeBlockPatch(task, index, target.start, target.estimate)
  } else if (target.type === 'resize-start') {
    patch = resizeBlockPatch(task, index, target.start, target.estimate, target.date)
  } else {
    // The lane or a slot of the grid: a listed block has no date-only form; the due block keeps the ordinary rules.
    return !!ref
  }
  if (patch) act(calendarEditWithUndo(task.id, patch))
  return true
}

const hhmm = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

/** A dragged listed block as a task for the drag's ghost and label: its day, start and length. */
export function timeBlockAsTask(id: string, taskMap: ReadonlyMap<string, Task>): Task | undefined {
  const ref = parseTimeBlockId(id)
  const task = ref && taskMap.get(ref.taskId)
  const block = task && allBlocks(task).find((b) => b.index === ref.index)
  return task && block ? { ...task, id, due: { date: block.date, time: block.time }, estimate_minutes: block.minutes } : undefined
}
