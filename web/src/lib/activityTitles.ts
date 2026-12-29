// The title a task had at the time of each activity entry (OpenSpec change
// activity-title-then): the rule shared with the server (TitleThen in
// internal/activity, pinned by the fixture's titles cases), and the device's way
// of attaching it to events. Only the activity lists load this module, so the
// first load does not carry it.
import { useLiveQuery } from 'dexie-react-hooks'
import { isEnvelope } from './crypto'
import { db } from './db'
import { UNDECRYPTABLE } from './e2ee'
import type { ActivityEvent } from './types'

/** A task's title op as titleThen needs it; `from` is the old value a device knows (`undefined` when unknown). */
export type TitleOp = { value: unknown; ts: number; device: string; from?: unknown }

/** Orders title ops by (ts, device), keeping input order for ties: the order last-writer-wins resolves them in. */
export function sortTitleOps<T extends TitleOp>(ops: T[]): T[] {
  return [...ops].sort((a, b) => (a.ts !== b.ts ? a.ts - b.ts : a.device < b.device ? -1 : a.device > b.device ? 1 : 0))
}

const text = (v: unknown) => (typeof v === 'string' && v !== '' ? v : undefined)

/**
 * The title a task had at an event's time (activity-title-then D2), from its title
 * ops sorted by sortTitleOps: the event's own rename, else the last title op at or
 * before it, else the known old value of the first one after it, else unknown.
 * Same as TitleThen in internal/activity; the fixture's titles cases pin both.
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

/** A title a device can show: not empty, not an envelope it could not open. */
const showable = (v: unknown) => (typeof v === 'string' && v !== '' && v !== UNDECRYPTABLE && !isEnvelope(v) ? v : undefined)

/**
 * Attaches to each event about a task its title at the event's time
 * (activity-title-then D5), worked out from the task's title entries this device
 * holds. They are read by task, not by project: a task may have been renamed
 * before it moved. An event that already has one (from the server) keeps it.
 * Only the activity lists call this; unread counts need no titles.
 */
export async function withTitlesThen<E extends ActivityEvent>(events: E[]): Promise<E[]> {
  const ids = [...new Set(events.flatMap((e) => (e.taskId && !e.taskTitleThen ? [e.taskId] : [])))]
  if (ids.length === 0) return events
  const entries = await db.activity.where('entityId').anyOf(ids).filter((r) => r.entity === 'task' && r.field === 'title').toArray()
  const byTask = new Map<string, TitleOp[]>()
  for (const r of sortTitleOps(entries)) {
    const op: TitleOp = { value: showable(r.value), ts: r.ts, device: r.device, ...(r.from !== undefined ? { from: showable(r.from) } : {}) }
    const list = byTask.get(r.entityId)
    if (list) list.push(op)
    else byTask.set(r.entityId, [op])
  }
  return events.map((e) => {
    if (!e.taskId || e.taskTitleThen) return e
    const then = showable(titleThen(e, byTask.get(e.taskId) ?? []))
    return then ? { ...e, taskTitleThen: then } : e
  })
}

/**
 * Events from a local read, live, with the titles at the time attached; undefined
 * until read. The activity lists pass their reader (projectActivity, feedEvents…).
 */
export function useActivityWithTitles<E extends ActivityEvent>(read: () => Promise<E[]>, deps: unknown[]): E[] | undefined {
  return useLiveQuery(async () => withTitlesThen(await read()), deps)
}
