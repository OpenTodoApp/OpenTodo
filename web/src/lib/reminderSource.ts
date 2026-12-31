// The date an offset reminder counts from (OpenSpec change subtask-reminders-follow-parent):
// a relative reminder counts from its task's due date, a deadline reminder from its
// deadline, and a subtask without that date of its own counts from the nearest task
// above it that has one. Derived from synced rows; the firing time each device writes
// is the only stored result. The Go twin is internal/zoned (ReminderSource), and both
// run web/src/lib/reminderSource.vectors.json.
import { keptOffset } from './reminderAtTime'
import { db } from './db'
import { deadlineFireAt, relativeFireAt } from './reminderTime'
import type { Reminder, Task } from './types'

export type OffsetKind = 'relative' | 'deadline'

/** Whether the task has the date a reminder of this kind counts from. */
export const hasOwnDate = (task: Pick<Task, 'due' | 'deadline'>, kind: OffsetKind): boolean =>
  kind === 'deadline' ? !!(task.deadline ?? null) : !!task.due

/** The firing time from the source's date and the offset; null without a source. A floating date is read in `floatingZone` when given, else in this device's zone. */
export function sourceFireAt(kind: OffsetKind, source: Pick<Task, 'due' | 'deadline'> | null, offset: number | null, floatingZone?: string): number | null {
  return kind === 'deadline' ? deadlineFireAt(source?.deadline ?? null, offset, floatingZone) : relativeFireAt(source?.due ?? null, offset, floatingZone)
}

/** Reads the tasks the walk needs, as the batch will leave them. */
export interface TaskReader {
  task(id: string): Promise<Task | undefined>
  children(id: string): Promise<Task[]>
}

/** The local database as it is. */
export const dbReader: TaskReader = {
  task: (id) => db.tasks.get(id),
  children: async (id) => (await db.tasks.where('parent_id').equals(id).toArray()).filter((t) => !t.deleted_at),
}

/** The task whose date the reminder counts from: the task itself, or the nearest task above with that date, read through `reader` (ancestors are few, so one read each); null when none has one. */
export async function readSource(task: Task, kind: OffsetKind, reader: TaskReader): Promise<Task | null> {
  const seen = new Set<string>()
  for (let t: Task | undefined = task; t && !seen.has(t.id); t = t.parent_id ? await reader.task(t.parent_id) : undefined) {
    seen.add(t.id)
    if (hasOwnDate(t, kind)) return t
  }
  return null
}

/** A task whose reminders of a kind may now count from another date. */
export interface Root { id: string; kind: OffsetKind }

/**
 * The tasks whose reminders of each kind follow the roots: each root, and below it every
 * subtask without that date of its own, down to one that has it (which counts from itself).
 */
export async function followers(roots: readonly Root[], reader: TaskReader): Promise<Map<OffsetKind, Map<string, Task>>> {
  const out = new Map<OffsetKind, Map<string, Task>>([['relative', new Map()], ['deadline', new Map()]])
  for (const { id, kind } of roots) {
    const seen = out.get(kind)!
    const root = await reader.task(id)
    if (!root || seen.has(id)) continue
    seen.set(id, root)
    for (const queue = [root]; queue.length; ) {
      for (const child of await reader.children(queue.pop()!.id)) {
        if (seen.has(child.id) || hasOwnDate(child, kind)) continue
        seen.set(child.id, child)
        queue.push(child)
      }
    }
  }
  return out
}

/** Each live offset reminder of the followers, with the firing time it counts to now. */
export async function followerFirings(roots: readonly Root[], reader: TaskReader): Promise<{ reminder: Reminder; fireAt: number | null; offset?: number }[]> {
  const byKind = await followers(roots, reader)
  const ids = [...new Set([...byKind.values()].flatMap((m) => [...m.keys()]))]
  if (!ids.length) return []
  const out: { reminder: Reminder; fireAt: number | null; offset?: number }[] = []
  const sources = new Map<string, Task | null>()
  for (const r of await db.reminders.where('task_id').anyOf(ids).toArray()) {
    if (r.deleted_at || (r.kind !== 'relative' && r.kind !== 'deadline')) continue
    const task = byKind.get(r.kind)!.get(r.task_id)
    if (!task) continue
    const key = `${r.kind}:${task.id}`
    if (!sources.has(key)) sources.set(key, await readSource(task, r.kind, reader))
    const source = sources.get(key)!
    // A reminder typed as a time of day keeps it (reminder-keeps-time D2).
    const kept = r.kind === 'relative' ? keptOffset(r, source?.due ?? null) : null
    out.push({ reminder: r, fireAt: sourceFireAt(r.kind, source, kept ?? r.offset_minutes), ...(kept !== null ? { offset: kept } : {}) })
  }
  return out
}
