// Projected occurrences of a recurring task (OpenSpec change series-occurrences,
// design D1, D2): the occurrences that would follow the series' current one inside a
// range, derived from the synced series row and its occurrence records and never
// written. One calculator for Plan, Day, Week, Month and Upcoming; the Go port is
// `recurrence.Rule.Occurrences`, pinned to this walk by occurrences.vectors.json.
import { addDaysISO, daysBetweenISO, localDueOf } from './dates'
import { spanOf } from './span'
import { followingOccurrence, type Rule } from './recurrence'
import { pieceRule, seriesBudget, seriesRule } from './recurring'
import type { Due, Task } from './types'

/** Projections drawn per series per range at most (planner-view D5's guard, series-occurrences D2). */
export const MAX_PROJECTIONS = 31

/** A future occurrence of a recurring task, derived and read-only. */
export interface Projection {
  id: string
  seriesId: string
  /** The day it falls on in the viewer's zone. */
  date: string
  /** The floating occurrence date it stands for (the series' calendar, series-exceptions). */
  occurrence: string
  time?: string
  title: string
  estimate_minutes: number | null
  priority: number
  position: number
  project_id: string | null
  /** The series has more occurrences in the range than the cap draws ("Showing the next 31 occurrences"). */
  capped?: true
  /** The series repeats after completion: its future dates are hypothetical, Open only (series-exceptions D4). */
  afterCompletion?: true
  /** The series is a habit: Skip reads "Skip this day". */
  habit?: true
  /**
   * A span series' occurrence (multi-day-tasks D6): its first day, `date` being its
   * last; the series' current length ending on the projected date.
   */
  spanFirst?: string
  /** Set by the views: the viewer may act on it (not a viewer of the project, a calendar rule). */
  actionable?: boolean
}

export interface OccurrenceWalk {
  /** Floating occurrence dates of the series inside the range, at most MAX_PROJECTIONS. */
  dates: string[]
  /** True when the cap stopped the walk before the range ended. */
  capped: boolean
}

const NO_EXCEPTIONS: ReadonlySet<string> = new Set()

/**
 * The walk shared with the server: from the current due, each next occurrence as if
 * every one were completed on time (calendar rules) or on its own day (completion-relative
 * rules; today for an overdue first step), counting `taken` occurrences already used
 * (done and open records, series-exceptions D9) so `for N times` stops it, and `until`.
 * A date in `except` is an exception of the series (series-exceptions M4): never
 * listed, and it uses up no occurrence. `local` maps a floating date to the viewer's
 * day it is compared with the range on (identity on the server). `max` is the cap; the
 * Year counts a whole year in one walk with a cap of its days (year-view D7).
 */
export function walkOccurrences(
  rule: Rule, due: string, today: string, taken: number, from: string, to: string,
  local: (date: string) => string = (d) => d, except: ReadonlySet<string> = NO_EXCEPTIONS, max = MAX_PROJECTIONS,
): OccurrenceWalk {
  const dates: string[] = []
  let cur = due
  // The walk reaches `from` first; the guard stops a runaway rule after that.
  const limit = max + 1 + Math.max(0, Math.min(3700, daysBetweenISO(cur, from))) + except.size
  let k = 0
  for (let i = 0; i < limit; i++) {
    const completedOn = rule.afterCompletion ? (i === 0 && cur < today ? today : cur) : today
    const next = followingOccurrence(rule, cur, today, completedOn, taken + k)
    if (next === null || next <= cur) break
    const seen = local(next)
    if (seen > to) break
    cur = next
    if (except.has(next)) continue
    k++
    if (seen >= from) {
      if (dates.length === max) return { dates, capped: true }
      dates.push(next)
    }
  }
  return { dates, capped: false }
}

/**
 * The first occurrence after `due` that is not an exception date, as completing the
 * current one with `taken` occurrences already used does; null when the end
 * condition comes first (series-exceptions M4; Go: recurrence.Rule.NextFree).
 * A completion-relative rule counts from the completion day alone: jumping over a
 * record on that date by another interval would move the due date further ahead
 * every time the task is completed again the same day (#3589), so its next date
 * stands even when a record already holds it.
 */
export function nextFree(rule: Rule, due: string | null, today: string, completedOn: string, taken: number, except: ReadonlySet<string>): string | null {
  let next = followingOccurrence(rule, due, today, completedOn, taken)
  for (let i = 0; next !== null && !rule.afterCompletion && except.has(next); i++) {
    if (i === 3700) return null
    next = followingOccurrence(rule, next, today, today, taken)
  }
  return next
}

/**
 * The projections of one series inside [from, to] (viewer's days): the occurrences
 * after its current one, with the series' time and zone, leaving out its exception
 * dates. `records` are the rows its occurrence records are read from (every task will do).
 */
export function occurrencesInRange(series: Task, records: readonly Task[], today: string, from: string, to: string, zone?: string): { projections: Projection[]; capped: boolean } {
  const rule = seriesRule(series)
  // A graduated habit projects nothing (habits-home D7).
  if (!rule || !series.due || series.habit_graduated_at != null) return { projections: [], capped: false }
  const base = series.due
  const dueOn = (date: string): Due => (base.time ? { date, time: base.time, ...(base.tz ? { tz: base.tz } : {}) } : { date })
  const b = seriesBudget(series, records, base.date, today)
  // A span series (multi-day-tasks D6): an occurrence due after the range still covers it from its first day.
  const span = spanOf(series)
  const reach = span ? addDaysISO(to, span.length - 1) : to
  const walk = walkOccurrences(pieceRule(rule, b), base.date, today, b.taken, from, reach, (d) => localDueOf(dueOn(d), zone).date, b.except)
  const projections = walk.dates.map((date): Projection => {
    const seen = localDueOf(dueOn(date), zone)
    return {
      ...(span ? { spanFirst: addDaysISO(seen.date, 1 - span.length) } : {}),
      id: `proj:${series.id}:${date}`, seriesId: series.id, date: seen.date, occurrence: date, ...(seen.time ? { time: seen.time } : {}),
      title: series.title, estimate_minutes: series.estimate_minutes, priority: series.priority, position: series.position, project_id: series.project_id,
      ...(walk.capped ? { capped: true as const } : {}),
      ...(rule.afterCompletion ? { afterCompletion: true as const } : {}),
      ...(series.habit ? { habit: true as const } : {}),
    }
  })
  return { projections, capped: walk.capped }
}

/** The projections of every series inside [from, to], in series order. */
export function projectedOccurrences(series: readonly Task[], records: readonly Task[], today: string, from: string, to: string, zone?: string): Projection[] {
  return series.flatMap((task) => occurrencesInRange(task, records, today, from, to, zone).projections)
}

/** A projection's id is `proj:<series>:<floating date>`. */
export const isProjectionId = (id: string): boolean => id.startsWith('proj:')

/** Projections by viewer's day. */
export function projectionsByDate(projections: readonly Projection[]): Map<string, Projection[]> {
  const out = new Map<string, Projection[]>()
  for (const p of projections) {
    const list = out.get(p.date)
    if (list) list.push(p)
    else out.set(p.date, [p])
  }
  return out
}
