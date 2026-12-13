// A relative reminder of an open repeating task fires again on each later occurrence
// day the series passes without being completed or skipped (OpenSpec change
// missed-occurrence-reminders, design D1, D3). Nothing is stored: the firing time is
// derived from the task's rule, its due and the reminder's offset, the same way on
// every device and on the server (internal/push repeat.go), pinned by the "repeat" vectors.
import { addDaysISO, todayISO } from './dates'
import { latestOccurrence, parseRule } from './recurrence'
import { isOccurrenceRecord } from './recurring'
import { dueInstant } from './reminderTime'
import type { Reminder, Task } from './types'

/**
 * The firing time of `r` for the latest occurrence day after the task's due, when
 * that is later than its stored `fire_at` and not after `now`; else null. Only a
 * live relative reminder of an open series with a calendar rule whose due has passed.
 */
export function repeatFireAt(r: Pick<Reminder, 'kind' | 'offset_minutes' | 'fire_at' | 'deleted_at'>, task: Task | undefined, now: number): number | null {
  const s = series(r, task, now)
  if (!s) return null
  const { rule, due, fireOn } = s
  const offset = (r.offset_minutes as number) * 60_000
  // The occurrence whose due instant is at most now − offset; the one on that very
  // day may still fire later today, then the one before it is the latest.
  let date = latestOccurrence(rule, due, todayISO(new Date(now - offset)))
  if (date && fireOn(date) > now) date = latestOccurrence(rule, due, addDaysISO(date, -1))
  if (!date) return null
  const fire = fireOn(date)
  return fire > (r.fire_at as number) ? fire : null
}

/**
 * The next repeat firing after `now`, within `days` days, of a reminder whose stored
 * firing has passed; else null. A device that arms notifications ahead (the phone
 * shells) needs it, since the stored `fire_at` stays on the missed day. Go: nextRepeatAt.
 */
export function nextRepeatFireAt(r: Pick<Reminder, 'kind' | 'offset_minutes' | 'fire_at' | 'deleted_at'>, task: Task | undefined, now: number, days = 8): number | null {
  const s = series(r, task, now)
  if (!s) return null
  const { rule, due, fireOn } = s
  // Day by day from the day before now − offset (a zoned due may sit a day apart).
  let date = addDaysISO(todayISO(new Date(now - (r.offset_minutes as number) * 60_000)), -1)
  for (let i = 0; i <= days + 1; i++, date = addDaysISO(date, 1)) {
    if (latestOccurrence(rule, due, date) !== date) continue
    const fire = fireOn(date)
    if (fire > now && fire > (r.fire_at as number)) return fire
  }
  return null
}

/** The open series a passed relative reminder repeats with, or null (the shared guards). */
function series(r: Pick<Reminder, 'kind' | 'offset_minutes' | 'fire_at' | 'deleted_at'>, task: Task | undefined, now: number) {
  if (r.deleted_at || r.kind !== 'relative' || r.offset_minutes == null || r.fire_at == null || r.fire_at > now) return null
  if (!task || task.completed_at || task.deleted_at || !task.recurrence || !task.due || isOccurrenceRecord(task)) return null
  const p = parseRule(task.recurrence)
  if (!p.ok || p.rule.afterCompletion) return null
  const due = task.due
  const offset = r.offset_minutes * 60_000
  return { rule: p.rule, due: due.date, fireOn: (date: string) => dueInstant({ ...due, date }) + offset }
}

/** The reminder as it fires now: its stored firing time, or the repeat's when later. */
export function withRepeat<T extends Pick<Reminder, 'kind' | 'offset_minutes' | 'fire_at' | 'deleted_at'>>(r: T, task: Task | undefined, now: number): T {
  const fire = repeatFireAt(r, task, now)
  return fire === null ? r : { ...r, fire_at: fire }
}
