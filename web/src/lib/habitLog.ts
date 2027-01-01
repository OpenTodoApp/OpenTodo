// Logging a habit's day without the app's screens (OpenSpec change
// habits-assistant, design D2): Set a past day (habits-home D6) and the routine
// step Log a habit on a device, the same writes as the server's log_habit
// (internal/habits PlanLog). Pure functions of the local rows.
import { habitDays, habitGoal, habitRule, habitTarget, isAvoidHabit, isGapHabit, isOpenHabit, pieceFor, editableDay, recordsByDate, scheduled } from './habits'
import { lineageOf } from './lineage'
import { nextAfterCompletion } from './recurrence'
import { occurrenceId } from './ids'
import type { Change } from './ops'
import { moveDates, occurrenceFields, recordDate } from './recurring'
import { planActOn } from './seriesPlan'
import type { Task } from './types'

/** What a past day (or an avoidance habit's day) can be set to (habits-home D6, habit-avoidance). */
export type DayChoice = 'done' | 'tiny' | 'skipped' | 'slipped' | 'clear'

/**
 * Setting a past scheduled day (D6): Done, Tiny, Skipped and Slipped write that date's
 * record (the derived id of the piece whose range holds it) without moving the
 * series; Clear tombstones it so a build day reads as missed and an avoid day as clean.
 * Null when there is nothing to write (Clear on a day without a record).
 */
export function planPastDay(series: Task, tasks: readonly Task[], date: string, choice: DayChoice, now: number, today: string): Change[] | null {
  const piece = pieceFor(series, tasks, date)
  const id = occurrenceId(piece.id, date)
  const existing = tasks.find((x) => x.id === id && !x.deleted_at)
  if (choice === 'clear') return existing ? [{ entity: 'task', entityId: id, patch: { deleted_at: now } }] : null
  const state = { completed_at: now, skipped: choice === 'skipped', slipped: choice === 'slipped', tiny: choice === 'tiny' }
  if (existing) return [{ entity: 'task', entityId: id, patch: state }]
  return [{ entity: 'task', entityId: id, patch: { ...occurrenceFields(piece, date, now, today), ...state } }]
}

/**
 * Setting a day from a habit's screens (D6): planPastDay, except on the day an
 * overdue habit still stands on (overdue-habit-past-days). There Done, Tiny and
 * Skipped act on that occurrence as on its own day: the record is written and the
 * series moves to its next scheduled day without a record, so it never passes today
 * unrecorded. A target or amount habit, and Clear, keep planPastDay; clearing today's
 * record also brings back a series that moved past today, as taking back a check-in
 * does, so the habit is due today again wherever it was completed from (#3912).
 */
export function planSetDay(series: Task, tasks: readonly Task[], date: string, choice: DayChoice, now: number, today: string): Change[] | null {
  if (isGapHabit(series)) return planGapDay(series, tasks, date, choice, now, today)
  const due = series.due?.date
  if (choice !== 'clear' && due === date && date < today && !habitTarget(series) && habitGoal(series) <= 0) {
    // `date` as the plan's today: the occurrence is acted on as on its own day, not caught up to today.
    const plan = planActOn(series, null, choice === 'skipped' ? { kind: 'skip' } : { kind: 'complete', tiny: choice === 'tiny' }, tasks, now, date)
    if (plan?.end) return [{ entity: 'task', entityId: series.id, patch: { completed_at: now } }]
    if (plan) return plan.changes
  }
  const changes = planPastDay(series, tasks, date, choice, now, today)
  if (changes && choice === 'clear' && date === today && !isAvoidHabit(series)) return [...changes, ...planBackToToday(series, tasks, today)]
  return changes
}

/**
 * Setting a day of a habit counted from its last check-in (habit-gap D3): any day up to
 * today can be set, its record written or cleared like a past day; then the series is
 * due the rule's days after the latest done, tiny or skipped day, or today when none is
 * left. Null when nothing changes.
 */
export function planGapDay(series: Task, tasks: readonly Task[], date: string, choice: DayChoice, now: number, today: string): Change[] | null {
  const rule = habitRule(series)
  if (!rule || date > today) return null
  const changes = planPastDay(series, tasks, date, choice, now, today)
  if (!changes) return null
  const records = recordsByDate(series.id, tasks)
  if (choice === 'clear') records.delete(date)
  else records.set(date, choice === 'skipped' ? 'skipped' : choice === 'tiny' ? 'tiny' : 'done')
  let last = ''
  for (const [d, m] of records) if (m !== 'open' && m !== 'slipped' && d > last) last = d
  const next = last ? nextAfterCompletion(rule, last) : today
  if (series.due && series.due.date !== next) changes.push({ entity: 'task', entityId: series.id, patch: moveDates(series, next, today) })
  return changes
}

/** Why a log cannot be planned (the server's codes). */
export type LogRefusal = 'not_a_habit' | 'invalid_input'

/**
 * Logs `date` of a habit as `state`, with an optional note (log_habit): its own
 * date, or today while it is overdue, completes or skips the current occurrence
 * and moves the series; an earlier scheduled day (or any day of an avoidance
 * habit) writes its record alone.
 */
export function planLog(series: Task, tasks: readonly Task[], date: string, state: Exclude<DayChoice, 'clear'>, note: string, now: number, today: string): Change[] | LogRefusal {
  if (!isOpenHabit(series) || !habitRule(series)) return 'not_a_habit'
  if (date > today) return 'invalid_input'
  const avoid = isAvoidHabit(series)
  if (avoid && (state === 'done' || state === 'tiny')) return 'invalid_input'
  if (!avoid && state === 'slipped') return 'invalid_input'
  const due = series.due?.date
  const withNote = (cs: Change[], recordId: string) => {
    if (note) for (const c of cs) if (c.entityId === recordId) c.patch.description = note
    return cs
  }
  if (!avoid && isGapHabit(series)) {
    const cs = planGapDay(series, tasks, date, state, now, today)
    return cs ? withNote(cs, occurrenceId(series.id, date)) : 'invalid_input'
  }
  if (!avoid && due && (date === due || (date === today && due < today))) {
    // An overdue habit's own day is acted on as on that day, as planSetDay does (overdue-habit-past-days).
    const at = date === due && due < today && !habitTarget(series) ? date : today
    const plan = planActOn(series, null, state === 'skipped' ? { kind: 'skip' } : { kind: 'complete', tiny: state === 'tiny' }, tasks, now, at)
    if (!plan) return 'invalid_input'
    if (plan.end) return [{ entity: 'task', entityId: series.id, patch: { completed_at: now } }]
    return withNote(plan.changes, plan.recordId)
  }
  const [cell] = habitDays(series, tasks, date, date, today)
  if (!cell || !editableDay(cell, today)) return 'invalid_input'
  const cs = planPastDay(series, tasks, date, state, now, today) ?? []
  return withNote(cs, occurrenceId(pieceFor(series, tasks, date).id, date))
}

/**
 * Takes back today's check-in (OpenSpec change habits-complete, design D4): today's
 * done or tiny record goes, and a series that moved past today is due today again,
 * its time, start and deadline moved alike. When a later day of the lineage has been
 * recorded since (an early check-in), only the record goes. Null when there is nothing
 * to take back, and for an amount habit, whose day follows its tallies.
 */
export function planUncheck(series: Task, tasks: readonly Task[], today: string, now: number): Change[] | null {
  if (!isOpenHabit(series) || habitGoal(series) > 0) return null
  if (isGapHabit(series)) {
    const mark = recordsByDate(series.id, tasks).get(today)
    return mark === 'done' || mark === 'tiny' ? planGapDay(series, tasks, today, 'clear', now, today) : null
  }
  const piece = pieceFor(series, tasks, today)
  const id = occurrenceId(piece.id, today)
  const record = tasks.find((x) => x.id === id && !x.deleted_at)
  if (!record?.completed_at || record.skipped) return null
  return [{ entity: 'task', entityId: id, patch: { deleted_at: now } }, ...planBackToToday(series, tasks, today)]
}

/**
 * The series' move back to today once today's check-in is gone (planUncheck, and
 * planAmount when the amount falls below the goal): nothing when it does not stand
 * past today, or when a later day of the lineage has been recorded since.
 */
export function planBackToToday(series: Task, tasks: readonly Task[], today: string): Change[] {
  const due = series.due?.date
  if (pieceFor(series, tasks, today).id !== series.id || !due || due <= today) return []
  const pieces = new Set(lineageOf(series, tasks).map((p) => p.task.id))
  const later = tasks.some((x) => !x.deleted_at && !!x.series_id && pieces.has(x.series_id) && (recordDate(x) ?? '') > today)
  return later ? [] : [{ entity: 'task', entityId: series.id, patch: moveDates(series, today, today) }]
}

/**
 * Whether completing `series` today is an overdue habit's check-in (checking-in an
 * overdue habit): an open habit without a target or an amount, due before `today`,
 * and scheduled on `today`. Cheap, from the row alone. `amount`: an amount habit counts
 * too, for the check-in its day's amount reaches (#4144).
 */
export function isOverdueToday(series: Task, today: string, amount = false): boolean {
  if (!series.habit || series.completed_at || series.deleted_at || habitTarget(series) || (!amount && habitGoal(series) > 0) || isGapHabit(series)) return false
  const rule = habitRule(series)
  return !!rule && !!series.due && series.due.date < today && scheduled(rule, series.due.date, today)
}

/**
 * An overdue habit's check-in (#2798): today gets the record, and the series moves
 * on as it would from its oldest open day, which stays unkept. The record's change
 * comes first. Null when it does not apply; the caller then completes as usual.
 */
export function planOverdueCheckIn(series: Task, rows: readonly Task[], tiny: boolean, now: number, today: string, amount = false): Change[] | null {
  if (!isOverdueToday(series, today, amount)) return null
  const plan = planActOn(series, null, { kind: 'complete', tiny }, rows, now, today)
  const record = planPastDay(series, rows, today, tiny ? 'tiny' : 'done', now, today)
  if (!plan || plan.end || !record) return null
  let changes = plan.changes.filter((c) => c.entityId !== plan.recordId)
  // Behind by one day only, the next day after it is today itself, which now has its
  // record: the series moves on from today instead, so it stands past today (#4144).
  const moved = changes.find((c) => c.entityId === series.id)
  if (series.due && ((moved?.patch.due as { date?: string } | null | undefined)?.date ?? '') <= today) {
    const fromToday = planActOn({ ...series, due: { ...series.due, date: today } }, null, { kind: 'complete', tiny }, rows, now, today)
    const again = fromToday && !fromToday.end ? fromToday.changes.find((c) => c.entityId === series.id) : undefined
    if (!again) return null
    changes = changes.map((c) => (c.entityId === series.id ? again : c))
  }
  return [...record, ...changes]
}
