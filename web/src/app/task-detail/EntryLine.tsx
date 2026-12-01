// How one time entry reads (OpenSpec change statistics-time-entries, design D3): its
// duration, its logical day and its span ("09:00–10:15", "14:05–now"), shared by the
// task's Time tab and the Statistics list so the two never word an entry differently.
import { formatMinutes } from '../../lib/duration'
import { formatDate, formatTime, hhmmOf, type ResolvedDateTime } from '../../lib/dates'
import { entryDay, minutesOf, spokenMinutes, type EntryLike } from '../../lib/time'
import { t } from '../../lib/i18n'

export interface EntryParts {
  /** The logical day it started on, YYYY-MM-DD. */
  day: string
  /** "Tue 14 Oct", compact. */
  dayText: string
  /** "09:00–10:15", or "14:05–now" while it runs. */
  span: string
  minutes: number
  /** "1h 15m". */
  duration: string
  /** "1 hour 15 minutes", for an accessible name. */
  spoken: string
  running: boolean
}

const clock = (ms: number, p: ResolvedDateTime) => formatTime(hhmmOf(new Date(ms)), p)

/** The parts of an entry's line, with a running entry counted to `now`. */
export function entryParts(entry: EntryLike, now: number, p: ResolvedDateTime): EntryParts {
  const day = entryDay(entry.started_at)
  const running = entry.ended_at === null
  const minutes = minutesOf(entry, now)
  return {
    day,
    dayText: formatDate(day, 'compact', p),
    span: `${clock(entry.started_at, p)}–${running ? t('now') : clock(entry.ended_at as number, p)}`,
    minutes,
    duration: formatMinutes(minutes),
    spoken: spokenMinutes(minutes),
    running,
  }
}
