// A relative reminder typed as a time of day keeps that time (OpenSpec change
// reminder-keeps-time, design D1-D3). Pure; mirrors internal/zoned/attime.go.
import { instantToLocalDue, viewerZone } from './dates'
import { DEFAULT_REMINDER_TIME } from './reminderTime'
import type { Due, Reminder } from './types'

const MAX_OFFSET = 525_600
const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/

function minutesOf(hhmm: string | undefined): number | null {
  const m = hhmm ? CLOCK.exec(hhmm) : null
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}

/**
 * The offset that puts a reminder at `at` (minutes after midnight) on the same day,
 * counted from the due, as `offset` did: at minus the offset is the old due's time
 * up to whole days, so the old due is not needed (design D2).
 */
export function atTimeOffset(offset: number, at: number, due: Due): number {
  const days = Math.ceil((offset - at) / 1440)
  return days * 1440 + at - (minutesOf(due.time) ?? minutesOf(DEFAULT_REMINDER_TIME)!)
}

/**
 * The offset a reminder takes once its due is `due`, or null when it keeps its own:
 * only a relative reminder with `at_time` whose firing still shows that time (one an
 * app without at_time moved is left, design D3).
 */
export function keptOffset(r: Pick<Reminder, 'kind' | 'offset_minutes' | 'fire_at'> & { at_time?: string | null }, due: Due | null, floatingZone?: string): number | null {
  const at = minutesOf(r.at_time ?? undefined)
  if (r.kind !== 'relative' || !due || at === null || r.offset_minutes === null) return null
  if (r.fire_at !== null && instantToLocalDue(r.fire_at, due.tz ?? floatingZone ?? viewerZone()).time !== r.at_time) return null
  const next = atTimeOffset(r.offset_minutes, at, due)
  // The op schema takes a year either way (internal/sync MaxReminderOffset).
  return next === r.offset_minutes || Math.abs(next) > MAX_OFFSET ? null : next
}
