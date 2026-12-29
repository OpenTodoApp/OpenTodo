// A task's title at the time of an activity event (OpenSpec change
// activity-title-then). Kept out of activity.ts so the first load does not
// carry it: only the project-wide activity lists (lazy) import it, never the
// unread counts. internal/activity TitleThen is the same rule; both suites run
// the "titles" cases of internal/activity/testdata/activity_fixture.json.
import { useLiveQuery } from 'dexie-react-hooks'
import { isEnvelope } from './crypto'
import { db } from './db'
import { displayValue, UNDECRYPTABLE } from './e2ee'
import type { ActivityEntry, ActivityEvent } from './types'

/** One title op of a task; `from` is the value it replaced, when this device knows it. */
export interface TitleOp { value: unknown; from?: unknown; ts: number; device: string }

const text = (v: unknown) => (typeof v === 'string' && v !== '' ? v : undefined)

/** Title ops in last-writer-wins order: by ts, then device, input order for ties. */
export function sortTitleOps<T extends TitleOp>(ops: T[]): T[] {
  return [...ops].sort((a, b) => a.ts - b.ts || (a.device < b.device ? -1 : a.device > b.device ? 1 : 0))
}

/**
 * The title an event's task had at the event's time (design D2), from the task's
 * title ops sorted by sortTitleOps; undefined when unknown.
 */
export function titleThen(ev: Pick<ActivityEvent, 'entity' | 'ts' | 'changes'>, ops: TitleOp[]): string | undefined {
  if (ev.entity === 'task') {
    const own = ev.changes.find((c) => c.field === 'title')
    if (own) return text(own.to)
  }
  let before: TitleOp | undefined
  for (const op of ops) {
    if (op.ts > ev.ts) return before ? text(before.value) : text(op.from)
    before = op
  }
  return before && text(before.value)
}

/** A stored title as shown: an envelope this device cannot open counts as unknown (design D6). */
async function readable(taskId: string, v: string | undefined, ts: number): Promise<string | undefined> {
  if (v === undefined || !isEnvelope(v)) return v
  const shown = await displayValue('task', taskId, 'title', v, ts)
  return typeof shown === 'string' && shown !== UNDECRYPTABLE ? text(shown) : undefined
}

/**
 * Give events their task's title at the time (design D5) from the title ops this
 * device holds, read by task id (a task may have been renamed before it moved).
 * A value the server sent is kept; an event left unknown is returned as is.
 */
export async function withTitlesThen<E extends ActivityEvent>(events: E[]): Promise<E[]> {
  const ids = [...new Set(events.filter((e) => e.taskId && !e.taskTitleThen).map((e) => e.taskId!))]
  if (ids.length === 0) return events
  const rows = await db.activity.where('entityId').anyOf(ids).filter((r) => r.entity === 'task' && r.field === 'title').toArray()
  const byTask = new Map<string, ActivityEntry[]>()
  for (const r of rows) byTask.set(r.entityId, [...(byTask.get(r.entityId) ?? []), r])
  for (const [id, list] of byTask) byTask.set(id, sortTitleOps(list))
  return Promise.all(events.map(async (e) => {
    if (!e.taskId || e.taskTitleThen) return e
    // A task's own rename names itself even without local ops.
    const then = await readable(e.taskId, titleThen(e, byTask.get(e.taskId) ?? []), e.ts)
    return then ? { ...e, taskTitleThen: then } : e
  }))
}

/** The events with their titles at the time, live; the events as they are until read. */
export function useTitlesThen<E extends ActivityEvent, L extends E[] | null | undefined>(events: L): L {
  const titled = useLiveQuery(async () => ({ of: events, list: events ? await withTitlesThen(events) : events }), [events])
  // Until this list is read, the events as they are (never an earlier list's titles).
  return (titled && titled.of === events ? titled.list : events) as L
}
