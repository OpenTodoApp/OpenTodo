// The tasks made from a whole note (OpenSpec change note-tasks, design D4): computed on
// the device from the live tasks, by their `note` origin.
import type { Task } from './types'

/** The note a task was made from, or null; an origin still encrypted names none. */
export function noteOf(task: Pick<Task, 'origin'>): string | null {
  const o = task.origin
  return o && typeof o === 'object' && o.kind === 'note' && o.id ? o.id : null
}

/** The open tasks made from each note, by note id, in one pass. */
export function openTasksByNote(tasks: readonly Task[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const task of tasks) {
    if (task.deleted_at || task.completed_at) continue
    const id = noteOf(task)
    if (id) out.set(id, (out.get(id) ?? 0) + 1)
  }
  return out
}

/** The tasks made from the note `noteId`: open ones first in the given order, then done ones. */
export function tasksFromNote(tasks: readonly Task[], noteId: string): Task[] {
  const mine = tasks.filter((x) => !x.deleted_at && noteOf(x) === noteId)
  return [...mine.filter((x) => !x.completed_at), ...mine.filter((x) => !!x.completed_at)]
}
