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
  if (r.deleted_at || r.kind !== 'relative' || r.offset_minutes == null || r.fire_at == null || r.fire_at > now) return null
  if (!task || task.completed_at || task.deleted_at || !task.recurrence || !task.due || isOccurrenceRecord(task)) return null
  const p = parseRule(task.recurrence)
  if (!p.ok || p.rule.afterCompletion) return null
  const due = task.due
  const offset = r.offset_minutes * 60_000
  const fireOn = (date: string) => dueInstant({ ...due, date }) + offset
  // The occurrence whose due instant is at most now − offset; the one on that very
  // day may still fire later today, then the one before it is the latest.
  let date = latestOccurrence(p.rule, due.date, todayISO(new Date(now - offset)))
  if (date && fireOn(date) > now) date = latestOccurrence(p.rule, due.date, addDaysISO(date, -1))
  if (!date) return null
  const fire = fireOn(date)
  return fire > r.fire_at ? fire : null
}

/** The reminder as it fires now: its stored firing time, or the repeat's when later. */
export function withRepeat<T extends Pick<Reminder, 'kind' | 'offset_minutes' | 'fire_at' | 'deleted_at'>>(r: T, task: Task | undefined, now: number): T {
  const fire = repeatFireAt(r, task, now)
  return fire === null ? r : { ...r, fire_at: fire }
}
