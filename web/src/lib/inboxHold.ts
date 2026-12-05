// A task scheduled while the Inbox is on screen keeps its row there (OpenSpec change
// inbox-scheduled-held, design D2; web-app "Scheduling from the Inbox keeps the task in
// sight"): dimmed, until the user leaves the Inbox, reloads, or another device changes
// the task. A held task is not an Inbox task (lib/inbox): counts, "to sort", Process and
// Inbox zero never see it. Interface state of this device, in memory only: never synced
// or written. The scheduling itself is the same undoable batch as anywhere (lib/undo).
import { useSyncExternalStore } from 'react'
import { db } from './db'
import { isInboxTask, isScheduled, type InboxFields } from './inbox'
import { createStore } from './store'
import { resettable } from './moduleState'
import type { Task } from './types'

type Clock = Record<string, { ts: number; device: string }>

export interface InboxHold {
  /** The task as the scheduling left it, for the toast's words before the list reads it. */
  task: Task
  /** The device (and its assistant) that wrote the scheduling: a change by any other ends the hold. */
  device: string
  /** The task's field clocks before the scheduling. */
  clock: Clock
}

const NONE: ReadonlyMap<string, InboxHold> = new Map()
const holds = createStore<ReadonlyMap<string, InboxHold>>('inboxHolds', NONE)
let visits = 0
// The tasks each undoable batch took out of the Inbox, for its toast (D3); read once.
const moved = new Map<string, string[]>()
resettable('inboxHold', () => { visits = 0; moved.clear() })

/** The Inbox list is on screen until the returned function runs, which ends every hold. */
export function enterInbox(): () => void {
  visits++
  let left = false
  return () => {
    if (left) return
    left = true
    visits = Math.max(0, visits - 1)
    if (visits === 0) { holds.set(NONE); moved.clear() }
  }
}

/** Whether the Inbox list is on screen. */
export const inboxShown = (): boolean => visits > 0

/** The held tasks, by id. */
export const useInboxHolds = holds.use
/** The held tasks now, for tests. @internal */
export const inboxHolds = holds.get

/** Ends the holds of `ids` (pruned by the list once they no longer apply). */
export function releaseHolds(ids: readonly string[]): void {
  if (!ids.some((id) => holds.get().has(id))) return
  const next = new Map(holds.get())
  for (const id of ids) next.delete(id)
  holds.set(next.size ? next : NONE)
}

/** The tasks the batch `entryId` took out of the Inbox to a date, once (the toast reads it). */
export function takeMoved(entryId: string | null | undefined): Task[] | null {
  if (!entryId) return null
  const ids = moved.get(entryId)
  if (!ids) return null
  moved.delete(entryId)
  const found = ids.map((id) => holds.get().get(id)?.task).filter((x): x is Task => !!x)
  return found.length ? found : null
}

/** Unplaced and scheduled: where a task the Inbox held went (no project, a date, a start or Someday). */
function scheduledAway(task: Task): boolean {
  return !task.deleted_at && !task.completed_at && task.project_id === null && isScheduled(task)
}

/** Whether the stored task was listed in the Inbox: unplaced, and no placed parent (read from the database). */
async function wasInInbox(task: Task): Promise<boolean> {
  const parents = new Map<string, InboxFields>()
  for (let id = task.parent_id, depth = 0; id && depth < 64; depth++) {
    const p = await db.tasks.get(id)
    if (!p) break
    parents.set(id, p)
    id = p.parent_id
  }
  return isInboxTask(task, (id) => parents.get(id))
}

/**
 * Before a batch is written (lib/undo applyBatch): while the Inbox is on screen, the
 * tasks it schedules out of the Inbox are held, so their rows never leave the list.
 * Returns their ids, or null when it holds none.
 */
export async function holdScheduled(changes: readonly { entity: string; entityId: string; patch: Record<string, unknown>; create?: boolean }[], device: string): Promise<string[] | null> {
  if (!inboxShown()) return null
  const found: [string, InboxHold][] = []
  for (const c of changes) {
    if (c.entity !== 'task' || c.create) continue
    if (!('due' in c.patch) && !('start' in c.patch) && !('sector' in c.patch)) continue
    const before = await db.tasks.get(c.entityId) as (Task & { _clock?: Clock }) | undefined
    if (!before || !await wasInInbox(before)) continue
    const after = { ...before, ...c.patch } as Task
    if (!scheduledAway(after)) continue
    found.push([c.entityId, { task: after, device, clock: { ...before._clock } }])
  }
  if (!found.length) return null
  const next = new Map(holds.get())
  for (const [id, h] of found) next.set(id, h)
  holds.set(next)
  return found.map(([id]) => id)
}

/** After the batch is stored: its toast names where these tasks went (D3). */
export function noteMoved(entryId: string, ids: readonly string[]): void {
  if (inboxShown()) moved.set(entryId, [...ids])
}

/** Whether another device changed the task since its hold began (a field whose clock is not this device's and is new). */
function changedElsewhere(task: Task & { _clock?: Clock }, hold: InboxHold): boolean {
  for (const [field, ck] of Object.entries(task._clock ?? {})) {
    if (ck.device === hold.device || ck.device === `assistant:${hold.device}`) continue
    const was = hold.clock[field]
    if (!was || was.ts !== ck.ts || was.device !== ck.device) return true
  }
  return false
}

/**
 * The live tasks still held, in `holds` order, and the holds that ended: a task gone,
 * done, put in a project, or changed on another device. A held task back in the Inbox
 * (Undo, or before its write lands) is an ordinary row again and is neither.
 */
export function heldTasks(map: ReadonlyMap<string, InboxHold>, taskOf: (id: string) => Task | undefined): { tasks: Task[]; ended: string[] } {
  const tasks: Task[] = []
  const ended: string[] = []
  for (const [id, hold] of map) {
    const task = taskOf(id)
    if (!task || task.deleted_at || task.completed_at || task.project_id !== null || changedElsewhere(task, hold)) ended.push(id)
    else if (scheduledAway(task)) tasks.push(task)
  }
  return { tasks, ended }
}

/** Whether a listed row is a held one: held, and no longer an Inbox task. */
export function heldRow(task: Task): boolean {
  return holds.get().has(task.id) && scheduledAway(task)
}

/** heldRow in a component, drawn again when the holds change. */
export function useHeldRow(task: Task): boolean {
  const read = () => heldRow(task)
  return useSyncExternalStore(holds.subscribe, read, read)
}
