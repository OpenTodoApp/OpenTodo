// Tracked time on this device (OpenSpec change `time-tracking`): the actions that
// write time entries and the live reads screens use. Pure rules are in time.ts.
//
// The API other features build on (focus-mode starts, pauses and stops entries
// through it):
//
//   startTracking(taskId, { now?, note?, focus? })
//                                              start an entry; the user's running one
//                                              ends at the new start in the same batch;
//                                              `focus` adds a Focus work session's mode,
//                                              session number and planned end
//   stopTracking({ now? })                     end the running entry (null: none ran)
//   toggleTracking(taskId)                     the `y` key: stop when this task's entry
//                                              runs, else start
//   logTime(taskId, startedAt, endedAt, note)  a closed entry (manual entries)
//   updateTimeEntry(id, { started_at?, ended_at?, note? }) / deleteTimeEntry(id)
//   repairRunning()                            the one-running-entry repair (design D2)
//   useRunningEntry(), useTaskEntries(id), useTaskTracked(id), useTrackedTotals(), useMinuteNow(active),
//   useOccurrenceStart(id)
//
// Every action is one mutateMany batch: applied locally at once, queued for the
// server, offline-safe. A pause is a stop; resuming starts a new entry (each
// stretch of work is one row). Only the author's entries can be changed: the
// server refuses other members' (time-tracking "Time entry authorship").
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { db } from './db'
import { derived, liveSnapshot } from './liveSnapshot'
import { getDeviceId, mutateMany, mutationTables, type Change } from './ops'
import { currentUserId, useMe } from './sharing'
import { currentTotals, isRunning, occurrenceStarts, ownMinutesOnDay, repairs, running, startBatch, totalsByTask, type Repair } from './time'
import { everyTask, useLiveTasks, useTasksOfEveryWorkspace } from './liveTasks'
import { uuid } from './ids'
import type { Task, TimeEntry } from './types'
import { LOCAL_ERRORS } from './localErrors'

/** An end before the start (the form and the actions refuse it). */
export class TimeRangeError extends Error {
  constructor() {
    super('The end is before the start')
    this.name = 'TimeRangeError'
  }
}

const endChanges = (list: readonly Repair[]): Change[] => list.map((r) => ({ entity: 'time_entry', entityId: r.id, patch: { ended_at: r.ended_at } }))

/** The signed-in account's entries (all of them, deleted ones too). */
async function ownEntries(me: string): Promise<TimeEntry[]> {
  return db.timeEntries.where('user_id').equals(me).toArray()
}

/**
 * What a Focus work session writes on its entry (OpenSpec change
 * focus-session-readable, design D2): the mode, the work session's number in the
 * Pomodoro cycle (0 otherwise) and when the stretch ends if nothing changes
 * (null for Flowtime). Readers outside the device (the REST route, MCP, the CLI)
 * show the session from these; the rest of the timer stays on the device.
 */
export interface EntryFocus {
  mode: string
  session: number
  plannedEndAt: number | null
}

/** The ops of a new entry. */
export function planEntry(id: string, taskId: string, me: string, device: string, startedAt: number, endedAt: number | null, note: string, now: number, focus?: EntryFocus): Change {
  return { entity: 'time_entry', entityId: id, patch: {
    task_id: taskId, user_id: me, started_at: startedAt, ended_at: endedAt, device_id: device, note, created_at: now, deleted_at: null,
    ...(focus ? { focus_mode: focus.mode, focus_session: focus.session, planned_end_at: focus.plannedEndAt } : {}),
  } }
}

async function signedIn(): Promise<string> {
  const me = await currentUserId()
  if (!me) throw new Error(LOCAL_ERRORS.notSignedIn)
  return me
}

/**
 * Start tracking `taskId` now: a new running entry, and the user's running entry
 * (and any other the repair would end) closed at the new start, in one batch.
 * Returns the new entry's id.
 */
export async function startTracking(taskId: string, opts: { now?: number; note?: string; focus?: EntryFocus } = {}): Promise<string> {
  const now = opts.now ?? Date.now()
  const me = await signedIn()
  const device = await getDeviceId()
  const id = uuid()
  await db.transaction('rw', mutationTables(), async () => {
    const closing = startBatch(await ownEntries(me), me, now)
    await mutateMany([...endChanges(closing), planEntry(id, taskId, me, device, now, null, opts.note ?? '', now, opts.focus)])
  })
  return id
}

/** Stop the running entry now. Returns its id, or null when none ran. */
export async function stopTracking(opts: { now?: number } = {}): Promise<string | null> {
  const now = opts.now ?? Date.now()
  const me = await signedIn()
  await getDeviceId()
  let stopped: string | null = null
  await db.transaction('rw', mutationTables(), async () => {
    const entries = await ownEntries(me)
    stopped = running(entries, me)?.id ?? null
    const closing = startBatch(entries, me, now)
    if (closing.length) await mutateMany(endChanges(closing))
  })
  return stopped
}

/**
 * The `y` key (design D5): stop when this task's entry is the running one, else
 * start it. `canStart: false` (a completed task) only stops.
 */
export async function toggleTracking(taskId: string, opts: { now?: number; canStart?: boolean } = {}): Promise<'started' | 'stopped' | 'none'> {
  const me = await signedIn()
  const current = running(await ownEntries(me), me)
  if (current?.task_id === taskId) {
    await stopTracking(opts)
    return 'stopped'
  }
  if (opts.canStart === false) return 'none'
  await startTracking(taskId, opts)
  return 'started'
}

/** Log a closed entry (the Time tab's form, quick add's spent time). Refuses an end before the start. */
export async function logTime(taskId: string, startedAt: number, endedAt: number, note = ''): Promise<string> {
  if (!(endedAt >= startedAt) || startedAt <= 0) throw new TimeRangeError()
  const me = await signedIn()
  const device = await getDeviceId()
  const id = uuid()
  await mutateMany([planEntry(id, taskId, me, device, startedAt, endedAt, note, Date.now())])
  return id
}

/**
 * Change an own entry's start, end or note; each field is its own op, so a
 * concurrent edit of another field on another device is kept. Refuses a change
 * that puts the end before the start.
 */
export async function updateTimeEntry(id: string, patch: Partial<Pick<TimeEntry, 'started_at' | 'ended_at' | 'note'>>): Promise<void> {
  const row = await db.timeEntries.get(id)
  if (!row) throw new Error(LOCAL_ERRORS.timeEntryNotFound)
  const start = patch.started_at ?? row.started_at
  const end = patch.ended_at !== undefined ? patch.ended_at : row.ended_at
  if (end !== null && end < start) throw new TimeRangeError()
  await mutateMany([{ entity: 'time_entry', entityId: id, patch }])
}

/** Move an entry to its tombstone. */
export async function deleteTimeEntry(id: string, now = Date.now()): Promise<void> {
  await mutateMany([{ entity: 'time_entry', entityId: id, patch: { deleted_at: now } }])
}

/**
 * The one-running-entry repair (design D2): when two devices started entries
 * while offline, every device ends the older ones at the newest start, writing
 * the same values, so the repair converges. Returns how many entries it ended.
 */
export async function repairRunning(): Promise<number> {
  const me = await currentUserId()
  if (!me) return 0
  await getDeviceId()
  let n = 0
  await db.transaction('rw', mutationTables(), async () => {
    const fix = repairs(await ownEntries(me), me)
    n = fix.length
    if (n) await mutateMany(endChanges(fix))
  })
  return n
}

// ---- live reads ----

const entryRows = liveSnapshot('time entries', () => db.timeEntries.toArray())
const liveOf = derived((all: TimeEntry[]) => all.filter((e) => !e.deleted_at))
const NO_ENTRIES: TimeEntry[] = []

/** Every live entry this device holds (every member's on shared tasks). */
export function useLiveEntries(): TimeEntry[] {
  const all = entryRows.use()
  return all ? liveOf(all) : NO_ENTRIES
}

/** The signed-in account id, live (null while loading or signed out). */
export { useMe }

/** The user's running entry, or null (the indicator, the menus, the `y` key). */
export function useRunningEntry(): TimeEntry | null {
  const entries = useLiveEntries()
  const me = useMe()
  return me ? running(entries, me) : null
}

/** A task's live entries, newest first (the Time tab). */
export function useTaskEntries(taskId: string): TimeEntry[] {
  const entries = useLiveEntries()
  return useMemo(() => entries.filter((e) => e.task_id === taskId).sort((a, b) => b.started_at - a.started_at || (a.id < b.id ? 1 : -1)), [entries, taskId])
}

/**
 * Now, refreshed on every minute boundary while `active` (one timer per caller,
 * none while nothing runs): running entries count to the current minute.
 */
export function useMinuteNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    setNow(Date.now())
    let timer: ReturnType<typeof setTimeout>
    const tick = () => {
      timer = setTimeout(() => { setNow(Date.now()); tick() }, 60000 - (Date.now() % 60000) + 5)
    }
    tick()
    return () => clearTimeout(timer)
  }, [active])
  return now
}

const NO_TOTALS: ReadonlyMap<string, number> = new Map()

/** The tracked minutes per task the filter reads (filter/evaluate.ts FilterContext). */
export interface TrackedTotals {
  /** Every entry of the task, as in 1.0: `tracked` in filters and saved views. */
  tracked: ReadonlyMap<string, number>
  /** A repeating task's current occurrence only (fix-recurring-tracked-time): the row chip, `tracked occurrence`. */
  trackedOccurrence: ReadonlyMap<string, number>
  /** A parent's own minutes (as `trackedOccurrence`) plus every entry of its subtasks at any depth, only for tasks whose subtasks have time (#4243). */
  withSubtasks?: ReadonlyMap<string, number>
}

const NO_TRACKED: TrackedTotals = { tracked: NO_TOTALS, trackedOccurrence: NO_TOTALS, withSubtasks: NO_TOTALS }

/**
 * Each ancestor of a task with tracked time gets that time added (#4243), its own time on top: the
 * row's "with subtasks" figure, as the panel's With subtasks line sums it. Deleted subtasks are left out.
 */
export function subtreeTotals(tracked: ReadonlyMap<string, number>, own: ReadonlyMap<string, number>, tasks: readonly Pick<Task, 'id' | 'parent_id' | 'deleted_at'>[]): ReadonlyMap<string, number> {
  if (tracked.size === 0) return NO_TOTALS
  const byId = new Map(tasks.map((x) => [x.id, x]))
  const sub = new Map<string, number>()
  for (const [id, minutes] of tracked) {
    const task = byId.get(id)
    if (!task || task.deleted_at) continue
    let parent = task.parent_id
    for (let depth = 0; parent && depth < 64; depth++) {
      const up = byId.get(parent)
      if (!up || up.deleted_at) break
      sub.set(parent, (sub.get(parent) ?? 0) + minutes)
      parent = up.parent_id
    }
  }
  if (sub.size === 0) return NO_TOTALS
  return new Map([...sub].map(([id, m]) => [id, m + (own.get(id) ?? 0)]))
}

const sameTotals = (a: ReadonlyMap<string, number>, b: ReadonlyMap<string, number>) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v)

/**
 * Every member's tracked minutes per task, shared by every row (design D4): two
 * maps recomputed when the entries or the tasks change and, while an entry runs, on
 * each minute boundary by one timer for the whole app. A row reads its own number,
 * so a tick re-renders only the rows whose total changed.
 */
const totals = (() => {
  let value: TrackedTotals = NO_TRACKED
  let timer: ReturnType<typeof setTimeout> | null = null
  let stop: (() => void) | null = null
  const listeners = new Set<() => void>()
  const recompute = () => {
    const all = entryRows.read()
    const live = all ? liveOf(all) : NO_ENTRIES
    const now = Date.now()
    const tracked = live.length ? totalsByTask(live, now) : NO_TOTALS
    const trackedOccurrence = live.length ? currentTotals(live, everyTask.read() ?? [], now) : NO_TOTALS
    const withSubtasks = subtreeTotals(tracked, trackedOccurrence, everyTask.read() ?? [])
    const sameAll = sameTotals(tracked, value.tracked), sameOcc = sameTotals(trackedOccurrence, value.trackedOccurrence)
    const sameSub = sameTotals(withSubtasks, value.withSubtasks ?? NO_TOTALS)
    if (!sameAll || !sameOcc || !sameSub) {
      value = { tracked: sameAll ? value.tracked : tracked, trackedOccurrence: sameOcc ? value.trackedOccurrence : trackedOccurrence, withSubtasks: sameSub ? value.withSubtasks : withSubtasks }
      for (const l of listeners) l()
    }
    if (timer) clearTimeout(timer)
    timer = live.some(isRunning) ? setTimeout(recompute, 60000 - (Date.now() % 60000) + 5) : null
  }
  return {
    subscribe(fn: () => void): () => void {
      listeners.add(fn)
      if (!stop) {
        const offEntries = entryRows.subscribe(recompute)
        const offTasks = everyTask.subscribe(recompute)
        stop = () => { offEntries(); offTasks() }
        recompute()
      }
      return () => {
        listeners.delete(fn)
        if (listeners.size === 0 && stop) {
          stop()
          stop = null
          if (timer) clearTimeout(timer)
          timer = null
          value = NO_TRACKED
        }
      }
    },
    read: () => value,
  }
})()

/** Every member's tracked minutes per task (the filter, saved views, the sidebar's counts), live and ticking: spread it into a filter context. */
export function useTrackedTotals(): TrackedTotals {
  return useSyncExternalStore(totals.subscribe, totals.read, totals.read)
}

/**
 * Whether any of these tasks has tracked time on its row (the estimate slot of a list,
 * sidebar-brand-and-row-grid D2). A boolean snapshot, so the list re-renders only when
 * the answer changes, never on each tick of a running entry. Off (`ids` null): false.
 */
export function useAnyTracked(ids: readonly string[] | null): boolean {
  const read = useCallback(() => {
    if (!ids) return false
    const occ = totals.read().trackedOccurrence
    if (occ.size === 0) return false
    for (const id of ids) if (occ.has(id)) return true
    return false
  }, [ids])
  return useSyncExternalStore(ids ? totals.subscribe : noSubscribe, read, read)
}
const noSubscribe = () => () => {}

/** One task's tracked minutes shown against its estimate, a repeating task's current occurrence; undefined without entries (rows). */
export function useTaskTracked(taskId: string): number | undefined {
  const read = useCallback(() => totals.read().trackedOccurrence.get(taskId), [taskId])
  return useSyncExternalStore(totals.subscribe, read, read)
}

/** A parent's tracked minutes with its subtasks' at any depth (#4243); undefined while no subtask has time. */
export function useTaskTrackedWithSubtasks(taskId: string): number | undefined {
  const read = useCallback(() => totals.read().withSubtasks?.get(taskId), [taskId])
  return useSyncExternalStore(totals.subscribe, read, read)
}

/**
 * The ids of a task's subtasks at every depth, completed ones included, deleted ones
 * left out (GitHub issue 3607): the panel adds their tracked time to the parent's.
 */
export function subtreeIds(tasks: readonly Pick<Task, 'id' | 'parent_id' | 'deleted_at'>[], taskId: string): Set<string> {
  const children = new Map<string, string[]>()
  for (const t of tasks) {
    if (t.deleted_at || !t.parent_id) continue
    children.set(t.parent_id, [...(children.get(t.parent_id) ?? []), t.id])
  }
  const out = new Set<string>()
  const stack = [...(children.get(taskId) ?? [])]
  while (stack.length) {
    const id = stack.pop() as string
    if (out.has(id) || id === taskId) continue
    out.add(id)
    stack.push(...(children.get(id) ?? []))
  }
  return out
}

/** The live time entries of a task's subtasks at every depth (subtreeIds). */
export function useSubtaskEntries(taskId: string): TimeEntry[] {
  const tasks = useTasksOfEveryWorkspace()
  const entries = useLiveEntries()
  return useMemo(() => {
    const ids = tasks ? subtreeIds(tasks, taskId) : new Set<string>()
    return ids.size ? entries.filter((e) => ids.has(e.task_id)) : []
  }, [tasks, entries, taskId])
}

/**
 * When a repeating task's current occurrence began (time.ts occurrenceStarts):
 * the panel counts the entries from then against the estimate. Undefined for
 * any other task, and for a series not yet completed or skipped.
 */
export function useOccurrenceStart(taskId: string): number | undefined {
  const tasks = useTasksOfEveryWorkspace()
  return useMemo(() => (tasks ? occurrenceStarts(tasks, new Set([taskId])).get(taskId) : undefined), [tasks, taskId])
}

/**
 * Today's header (time-tracking D4): the estimates of the listed open tasks and the
 * user's own minutes that started on `day` (live tasks only), running ones to the
 * current minute. Both computed on the device, nothing stored or sent.
 */
export function useDayTotals(listed: readonly Pick<Task, 'estimate_minutes' | 'completed_at'>[], day: string, enabled = true): { planned: number; tracked: number } {
  const entries = useLiveEntries()
  const me = useMe()
  const tasks = useLiveTasks()
  const mine = useMemo(() => (enabled && me ? entries.filter((e) => e.user_id === me) : NO_ENTRIES), [entries, me, enabled])
  const now = useMinuteNow(mine.some(isRunning))
  return useMemo(() => {
    if (!enabled) return { planned: 0, tracked: 0 }
    const live = new Set((tasks ?? []).map((x) => x.id))
    const planned = listed.reduce((n, x) => n + (x.completed_at ? 0 : x.estimate_minutes ?? 0), 0)
    return { planned, tracked: ownMinutesOnDay(mine, me, day, now, (id) => live.has(id)) }
  }, [enabled, listed, mine, me, day, now, tasks])
}

/**
 * Runs the repair whenever the user holds two running entries (after a sync
 * brought another device's start). Mounted once by the shell.
 */
export function useRunningRepair(): void {
  const entries = useLiveEntries()
  const me = useMe()
  const count = me ? entries.filter((e) => e.user_id === me && isRunning(e)).length : 0
  useEffect(() => {
    if (count > 1) void repairRunning().catch((err) => console.warn('time entry repair:', err))
  }, [count])
}
