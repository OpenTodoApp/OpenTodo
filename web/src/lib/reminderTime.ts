// Pure reminder time arithmetic (OpenSpec change `reminders`), shared by the data
// layer, the in-app watcher and the UI. No imports from the data layer so ops.ts
// can use it without a cycle (dates.ts is pure).
import { hhmmOf, isZoned, todayISO, zonedInstant } from './dates'
import type { Due, Reminder, Task } from './types'
import { t, msg, translatedList } from './i18n'

/** Due time assumed for a task that has a date but no time (local wall clock). */
export const DEFAULT_REMINDER_TIME = '09:00'

/**
 * The instant a due denotes: a zoned due (absolute-datetimes) is its wall time in
 * its own zone; a floating date/time is read in this device's time zone, or in
 * `floatingZone` when given (reminders-follow-zone: the zone a device has left).
 */
export function dueInstant(due: Due, floatingZone?: string): number {
  if (isZoned(due)) {
    try {
      return zonedInstant(due.date, due.time, due.tz)
    } catch {
      // Unknown zone in this browser: fall back to the floating reading.
    }
  }
  if (floatingZone) return zonedInstant(due.date, due.time ?? DEFAULT_REMINDER_TIME, floatingZone)
  const [y, m, d] = due.date.split('-').map(Number)
  const [hh, mm] = (due.time ?? DEFAULT_REMINDER_TIME).split(':').map(Number)
  return new Date(y, m - 1, d, hh, mm, 0, 0).getTime()
}

/** Firing instant of a relative reminder: due time plus offset, null without a due date. */
export function relativeFireAt(due: Due | null, offsetMinutes: number | null, floatingZone?: string): number | null {
  if (!due) return null
  return dueInstant(due, floatingZone) + (offsetMinutes ?? 0) * 60_000
}

/**
 * Firing instant of a deadline reminder (OpenSpec change `deadlines`, design D5):
 * 09:00 local on the deadline day plus offset, null without a deadline.
 */
export function deadlineFireAt(deadline: string | null | undefined, offsetMinutes: number | null, floatingZone?: string): number | null {
  if (!deadline) return null
  return dueInstant({ date: deadline }, floatingZone) + (offsetMinutes ?? 0) * 60_000
}

/** The firing that `delivered_at` acknowledges is the current one (not an earlier, snoozed or moved one). */
export function isDelivered(r: Pick<Reminder, 'delivered_at' | 'fire_at'>): boolean {
  return r.delivered_at !== null && r.fire_at !== null && r.delivered_at >= r.fire_at
}

/** Dismissed for the current firing. A dismissal older than fire_at belongs to an earlier firing. */
export function isDismissed(r: Pick<Reminder, 'dismissed_at' | 'fire_at'>): boolean {
  return r.dismissed_at !== null && r.fire_at !== null && r.dismissed_at >= r.fire_at
}

/**
 * Whether a reminder should be shown now: it has fired, is live, not dismissed for
 * this firing, and its task exists and is neither completed nor deleted.
 */
export function isDue(r: Reminder, task: Task | undefined, now: number): boolean {
  if (r.deleted_at || r.fire_at === null || r.fire_at > now) return false
  if (isDismissed(r)) return false
  return !!task && !task.completed_at && !task.deleted_at
}

export type SnoozeChoice = '10m' | '1h' | 'tomorrow'

/** The new firing instant for a snooze choice: +10 min, +1 h, or tomorrow at 09:00 local. */
export function snoozeUntil(choice: SnoozeChoice, now: number): number {
  if (choice === '10m') return now + 10 * 60_000
  if (choice === '1h') return now + 60 * 60_000
  const d = new Date(now)
  const [hh, mm] = DEFAULT_REMINDER_TIME.split(':').map(Number)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, hh, mm, 0, 0).getTime()
}

/** A local date and wall-clock time for an instant (the date and time fields edit these). */
export function toLocalParts(ms: number): { date: string; time: string } {
  const d = new Date(ms)
  return { date: todayISO(d), time: hhmmOf(d) }
}

/** The instant of a local date and wall-clock time. */
export function fromLocalParts(date: string, time: string): number | null {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  const tm = /^(\d{2}):(\d{2})$/.exec(time)
  if (!dm || !tm) return null
  return new Date(+dm[1], +dm[2] - 1, +dm[3], +tm[1], +tm[2]).getTime()
}

/** Snooze until… (issue #3123) starts at the next full hour, local time. */
export function snoozeUntilStart(now: number): { date: string; time: string } {
  const d = new Date(now)
  return toLocalParts(new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1, 0, 0, 0).getTime())
}

/** Presets offered in the detail panel, in minutes relative to the due time. */
export const RELATIVE_PRESETS: { minutes: number; label: string }[] = translatedList([
  { minutes: 0, label: msg('At the do time') },
  { minutes: -10, label: msg('10 minutes before') },
  { minutes: -30, label: msg('30 minutes before') },
  { minutes: -60, label: msg('1 hour before') },
  { minutes: -1440, label: msg('1 day before') },
], 'label')

/** Deadline reminder presets (OpenSpec change `deadlines`): offsets from 09:00 on the deadline. */
export const DEADLINE_PRESETS: { minutes: number; label: string }[] = translatedList([
  { minutes: 0, label: msg('On the deadline') },
  { minutes: -1440, label: msg('1 day before the deadline') },
], 'label')

/** Human label of a deadline reminder offset ("On the deadline", "1 day before the deadline"). */
export function deadlineOffsetLabel(minutes: number | null): string {
  if ((minutes ?? 0) === 0) return t('On the deadline')
  return t('{offset} the deadline', { offset: offsetLabel(minutes) })
}

/** Human label of a relative offset ("30 minutes before", "2 hours after"). */
export function offsetLabel(minutes: number | null): string {
  const m = minutes ?? 0
  if (m === 0) return t('At the do time')
  const abs = Math.abs(m)
  const unit = abs % 1440 === 0 ? [abs / 1440, 'day'] : abs % 60 === 0 ? [abs / 60, 'hour'] : [abs, 'minute']
  const [n, u] = unit as [number, string]
  return t('{unit, select, day {{n, plural, one {# day} other {# days}}} hour {{n, plural, one {# hour} other {# hours}}} other {{n, plural, one {# minute} other {# minutes}}}} {when, select, before {before} other {after}}', { n, unit: u, when: m < 0 ? 'before' : 'after' })
}
