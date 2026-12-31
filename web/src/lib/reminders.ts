// Reminder writes (OpenSpec change `reminders`). Every helper is an ordinary
// field-level mutation through mutate(), so reminders work offline and converge by
// last-writer-wins like tasks. Relative reminders are kept in step with their
// task's due time, and deadline reminders with its deadline, by mutateMany (see
// reminderFollowUps in ops.ts).
import { db, getMeta, setMeta } from './db'
import { isKnownZone, isZoned, viewerZone } from './dates'
import { mutate, mutateMany, type Change } from './ops'
import { isDelivered, isDismissed, snoozeUntil, type SnoozeChoice } from './reminderTime'
import { dbReader, followerFirings, readSource, sourceFireAt, type Root } from './reminderSource'
import type { Op, Reminder, Task } from './types'
import { uuid } from './ids'
import { LOCAL_ERRORS } from './localErrors'

/** A time reminder may repeat every 15 to 1,440 minutes until its task is completed (repeating-reminders); null stops it. */
type Repeat = { repeat_minutes?: number | null }

export type ReminderInput =
  | ({ kind: 'relative'; offset_minutes: number } & Repeat)
  | ({ kind: 'absolute'; fire_at: number } & Repeat)
  /** Offset from 09:00 local on the task's deadline (OpenSpec change `deadlines`). */
  | ({ kind: 'deadline'; offset_minutes: number } & Repeat)
  /** Fires on a phone that enters or leaves the circle around the task's location (location-reminders). */
  | { kind: 'arrive' | 'leave'; radius_m: number }

/** location-reminders D1: a whole number of metres from 100 to 5,000. */
function checkRadius(m: number): void {
  if (!Number.isInteger(m) || m < 100 || m > 5000) throw new Error('radius must be 100 to 5000 metres')
}

/** repeating-reminders D1: null, or a whole number of minutes from 15 to 1,440. */
export function checkRepeat(m: number | null | undefined): number | null {
  if (m == null) return null
  if (!Number.isInteger(m) || m < 15 || m > 1440) throw new Error('repeat must be 15 to 1440 minutes')
  return m
}

/** The kind-dependent fields of a reminder: a location kind never has a time or offset, other kinds no radius. */
async function shapeOf(input: ReminderInput, task: Task | undefined): Promise<Pick<Reminder, 'kind' | 'offset_minutes' | 'fire_at' | 'radius_m'>> {
  if ('radius_m' in input) {
    checkRadius(input.radius_m)
    return { kind: input.kind, offset_minutes: null, fire_at: null, radius_m: input.radius_m }
  }
  if (input.kind === 'absolute') {
    if (!(input.fire_at > 0)) throw new Error(LOCAL_ERRORS.reminderTimeRequired)
    return { kind: 'absolute', offset_minutes: null, fire_at: input.fire_at, radius_m: null }
  }
  if (!Number.isInteger(input.offset_minutes)) throw new Error(LOCAL_ERRORS.offsetNotWhole)
  // From the due time (relative) or the deadline day (deadline), the task's own or the nearest above (subtask-reminders-follow-parent).
  const source = task ? await readSource(task, input.kind, dbReader) : null
  return { kind: input.kind, offset_minutes: input.offset_minutes, fire_at: sourceFireAt(input.kind, source, input.offset_minutes), radius_m: null }
}

/** Add a reminder to a task; returns its id. A relative reminder with no date to count from has no firing time yet. */
export async function addReminder(taskId: string, input: ReminderInput, now = Date.now()): Promise<string> {
  const task = await db.tasks.get(taskId)
  if (!task || task.deleted_at) throw new Error(LOCAL_ERRORS.taskNotFound)
  const id = uuid()
  const { radius_m, ...shape } = await shapeOf(input, task)
  const repeat = 'repeat_minutes' in input ? checkRepeat(input.repeat_minutes) : null
  await mutate('reminder', id, {
    task_id: taskId,
    ...shape,
    // Only a location reminder writes a radius; the others keep the field's default.
    ...(radius_m != null ? { radius_m } : {}),
    ...(repeat != null ? { repeat_minutes: repeat } : {}),
    delivered_at: null,
    dismissed_at: null,
    created_at: now,
    deleted_at: null,
  })
  return id
}

/**
 * Edit a reminder: change its offset (relative) or moment (absolute), or switch
 * kind. The firing time is recomputed and delivery state cleared when it moves.
 */
export async function updateReminder(id: string, input: ReminderInput): Promise<void> {
  const r = await db.reminders.get(id)
  if (!r || r.deleted_at) throw new Error('reminder not found')
  const task = await db.tasks.get(r.task_id)
  const shape = await shapeOf(input, task)
  const patch: Partial<Reminder> = { kind: shape.kind, offset_minutes: shape.offset_minutes, fire_at: shape.fire_at }
  if (shape.radius_m != null || r.radius_m != null) patch.radius_m = shape.radius_m
  // A reminder set by hand is no longer the time of day typed in quick add (reminder-keeps-time D3).
  if (r.at_time && (shape.kind !== r.kind || shape.offset_minutes !== r.offset_minutes)) patch.at_time = null
  // Another interval leaves the firing and its delivery state alone (repeating-reminders).
  if ('repeat_minutes' in input) {
    const repeat = checkRepeat(input.repeat_minutes)
    if (repeat !== (r.repeat_minutes ?? null)) patch.repeat_minutes = repeat
  }
  // A moved firing time, or another circle, fires again.
  if (patch.fire_at !== r.fire_at || shape.kind !== r.kind || (shape.radius_m != null && shape.radius_m !== r.radius_m)) {
    patch.delivered_at = null
    patch.dismissed_at = null
  }
  await mutate('reminder', id, patch)
}

/** Tombstone a reminder. */
export async function deleteReminder(id: string, now = Date.now()): Promise<void> {
  await mutate('reminder', id, { deleted_at: now })
}

/**
 * Snooze: a new firing time (10 min, 1 h or tomorrow 09:00, or an explicit
 * instant) with delivered and dismissed state cleared, so it fires again. The
 * kind and offset are kept: a relative reminder on a recurring task still follows
 * the next occurrence once the series rolls forward (that due change recomputes it).
 */
export async function snoozeReminder(id: string, choice: SnoozeChoice | number, now = Date.now()): Promise<number> {
  const fireAt = typeof choice === 'number' ? choice : snoozeUntil(choice, now)
  await mutate('reminder', id, { fire_at: fireAt, delivered_at: null, dismissed_at: null })
  return fireAt
}

/** A dismissed location reminder watches its place again (location-reminders D2 "Arm again"). */
export async function rearmReminder(id: string): Promise<void> {
  await mutate('reminder', id, { dismissed_at: null })
}

/** Mark a reminder urgent or not (ios-urgent-alarms D1): its firing and delivery state stay as they are. */
export async function setReminderUrgent(id: string, urgent: boolean): Promise<void> {
  await mutate('reminder', id, { urgent })
}

/** Dismiss the current firing. */
export async function dismissReminder(id: string, now = Date.now()): Promise<void> {
  await mutate('reminder', id, { dismissed_at: now })
}

export function sortReminders(list: Reminder[]): Reminder[] {
  return [...list].sort((a, b) => (a.fire_at ?? Infinity) - (b.fire_at ?? Infinity) || a.created_at - b.created_at)
}

/**
 * Reminders are personal (OpenSpec `reminders` with `project-sharing`): they live
 * in their creator's personal scope, so when another member moves the due date of
 * a task in a shared project, that member's device cannot rewrite our relative
 * reminders. After pulling, this device recomputes them itself for every shared
 * task whose due arrived in `ops`, and for the subtasks below it that count from it
 * (subtask-reminders-follow-parent); a shared task moved under another parent too.
 * Personal tasks are left alone: there the device that changed the due wrote the
 * reminders in the same batch. Deadline reminders follow an arriving deadline the
 * same way (OpenSpec change `deadlines`).
 */
export async function followSharedDueChanges(ops: Op[]): Promise<number> {
  const fields = new Map<string, Set<string>>()
  for (const o of ops) {
    if (o.entity !== 'task' || (o.field !== 'due' && o.field !== 'deadline' && o.field !== 'parent_id')) continue
    fields.set(o.entityId, (fields.get(o.entityId) ?? new Set()).add(o.field))
  }
  if (fields.size === 0) return 0
  // Read in bulk (performance-10k): a first sync's page dates hundreds of tasks.
  const tasks = (await db.tasks.bulkGet([...fields.keys()])).filter((t): t is Task => !!t && !!t.project_id && !t.deleted_at)
  const projects = [...new Set(tasks.map((t) => t.project_id as string))]
  const shared = new Set((await db.memberships.bulkGet(projects)).filter((m) => !!m).map((m) => m.projectId))
  const roots: Root[] = []
  for (const t of tasks) {
    if (!shared.has(t.project_id as string)) continue
    const f = fields.get(t.id)!
    if (f.has('due') || f.has('parent_id')) roots.push({ id: t.id, kind: 'relative' })
    if (f.has('deadline') || f.has('parent_id')) roots.push({ id: t.id, kind: 'deadline' })
  }
  if (roots.length === 0) return 0
  const changes: Change[] = []
  for (const { reminder: r, fireAt, offset } of await followerFirings(roots, dbReader)) {
    if (fireAt === r.fire_at) continue
    changes.push({ entity: 'reminder', entityId: r.id, patch: { fire_at: fireAt, delivered_at: null, dismissed_at: null, ...(offset !== undefined ? { offset_minutes: offset } : {}) } })
  }
  if (changes.length) await mutateMany(changes)
  return changes.length
}

/**
 * Offset reminders saved before subtasks counted from their parent's date had no
 * firing time (subtask-reminders-follow-parent D4): this device gives each one the time
 * it counts to now. One whose time has already passed is written dismissed, so it stays
 * silent instead of firing late in a burst. Idempotent: a reminder with a firing time
 * is left alone, so it runs after every completed pull.
 */
export async function fillInheritedReminders(now = Date.now()): Promise<number> {
  const unset = (await db.reminders.filter((r) => r.fire_at === null && !r.deleted_at && (r.kind === 'relative' || r.kind === 'deadline')).toArray())
  if (!unset.length) return 0
  const changes: Change[] = []
  const tasks = await db.tasks.bulkGet([...new Set(unset.map((r) => r.task_id))])
  const byId = new Map(tasks.filter((t): t is Task => !!t && !t.deleted_at).map((t) => [t.id, t]))
  for (const r of unset) {
    const task = byId.get(r.task_id)
    if (!task || task.completed_at) continue
    const kind = r.kind as 'relative' | 'deadline'
    const fireAt = sourceFireAt(kind, await readSource(task, kind, dbReader), r.offset_minutes)
    if (fireAt === null) continue
    changes.push({ entity: 'reminder', entityId: r.id, patch: fireAt <= now ? { fire_at: fireAt, dismissed_at: now } : { fire_at: fireAt } })
  }
  if (changes.length) await mutateMany(changes)
  return changes.length
}

/** The zone this device last computed floating reminders in (reminders-follow-zone D2). */
export const REMINDER_ZONE_KEY = 'reminder_zone'

/**
 * A floating due or deadline means the same wall-clock time wherever the person is
 * (reminders-follow-zone): when this device's time zone changes from `from` to `to`,
 * every pending offset reminder counting from a floating date moves to that wall time
 * in `to`. Only a reminder still holding the firing computed in `from` moves, so one
 * snoozed, or moved by a device elsewhere, keeps its time; a zoned due (an instant) and
 * an absolute reminder never move. Ordinary ops, so the move syncs and the server's
 * push and the other devices' schedules follow.
 */
export async function followZoneChange(from: string, to: string, now = Date.now()): Promise<number> {
  if (from === to || !isKnownZone(from) || !isKnownZone(to)) return 0
  const pending = await db.reminders.filter((r) => !r.deleted_at && (r.kind === 'relative' || r.kind === 'deadline') && r.fire_at !== null && r.fire_at > now && !isDelivered(r) && !isDismissed(r)).toArray()
  if (!pending.length) return 0
  const tasks = await db.tasks.bulkGet([...new Set(pending.map((r) => r.task_id))])
  const byId = new Map(tasks.filter((t): t is Task => !!t && !t.deleted_at && !t.completed_at).map((t) => [t.id, t]))
  const changes: Change[] = []
  for (const r of pending) {
    const task = byId.get(r.task_id)
    if (!task) continue
    const kind = r.kind as 'relative' | 'deadline'
    const source = await readSource(task, kind, dbReader)
    // A zoned due is an instant: its reminders already fire at the right moment everywhere.
    if (!source || (kind === 'relative' && source.due && isZoned(source.due))) continue
    if (sourceFireAt(kind, source, r.offset_minutes, from) !== r.fire_at) continue
    const next = sourceFireAt(kind, source, r.offset_minutes, to)
    if (next === null || next === r.fire_at) continue
    changes.push({ entity: 'reminder', entityId: r.id, patch: { fire_at: next } })
  }
  if (changes.length) await mutateMany(changes)
  return changes.length
}

/** The run in progress, which clears itself when done. */
const following: { run: Promise<number> | null } = { run: null }

/**
 * Compares this device's zone with the one it last computed reminders in and, when
 * they differ, moves the floating reminders (followZoneChange). Runs after every
 * completed pull and when the app sees the zone change; one run at a time. A device's
 * first run only records its zone.
 */
export function followDeviceZone(now = Date.now()): Promise<number> {
  if (following.run) return following.run
  following.run = (async () => {
    const to = viewerZone()
    const from = await getMeta<string | null>(REMINDER_ZONE_KEY, null)
    if (from === to) return 0
    const moved = from ? await followZoneChange(from, to, now) : 0
    await setMeta(REMINDER_ZONE_KEY, to)
    return moved
  })().finally(() => { following.run = null })
  return following.run
}
