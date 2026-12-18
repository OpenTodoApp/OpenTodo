// Logging a habit's day without the app's screens (OpenSpec change
// habits-assistant, design D2): Set a past day (habits-home D6) and the routine
// step Log a habit on a device, the same writes as the server's log_habit
// (internal/habits PlanLog). Pure functions of the local rows.
import { habitDays, habitGoal, habitRule, habitTarget, isAvoidHabit, isOpenHabit, pieceFor, scheduled, editableDay } from './habits'
import { lineageOf } from './lineage'
import { occurrenceId } from './ids'
import { nextFree } from './occurrences'
import type { Change } from './ops'
import { moveDates, occurrenceFields, pieceRule, recordDate, seriesBudget } from './recurring'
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

/** Whether `today` is a day the habit is scheduled on (or already has a record for): check-in logs today then. */
export function todayScheduled(series: Task, tasks: readonly Task[], today: string): boolean {
  const rule = habitRule(series)
  if (!rule) return false
  if (scheduled(rule, series.due?.date ?? null, today)) return true
  const id = occurrenceId(pieceFor(series, tasks, today).id, today)
  return tasks.some((x) => x.id === id && !x.deleted_at)
}

/**
 * Logging today (habit-checkin-today D1): today's record, and — when the series is
 * due on or before today and today is its own piece — the series rolled to the
 * first scheduled date after today. Missed days in between stay missed. When the
 * end condition leaves no next date, the series completes like planCurrent's end.
 * Null when there is nothing to write.
 */
export function planTodayLog(series: Task, tasks: readonly Task[], choice: Exclude<DayChoice, 'clear'>, now: number, today: string): Change[] | null {
  if (!isOpenHabit(series) || !habitRule(series) || isAvoidHabit(series)) return null
  const rec = planPastDay(series, tasks, today, choice, now, today)
  if (!rec) return null
  const due = series.due?.date
  const piece = pieceFor(series, tasks, today)
  if (!due || due > today || piece.id !== series.id) return rec
  const rule = habitRule(series)!
  const b = seriesBudget(series, tasks, today, today)
  let next = nextFree(pieceRule(rule, b), due, today, today, b.taken, b.except)
  // The roll lands strictly after today (nextFree can land on today itself).
  while (next !== null && next <= today) next = nextFree(pieceRule(rule, b), next, today, today, b.taken, b.except)
  if (next === null) return [{ entity: 'task', entityId: series.id, patch: { completed_at: now } }]
  return [...rec, { entity: 'task', entityId: series.id, patch: moveDates(series, next, today) }]
}

/** Why a log cannot be planned (the server's codes). */
export type LogRefusal = 'not_a_habit' | 'invalid_input'

/**
 * Logs `date` of a habit as `state`, with an optional note (log_habit): its own
 * date completes or skips the current occurrence and moves the series; today
 * while the series is overdue logs today and rolls the series past today
 * (habit-checkin-today D1); an earlier scheduled day (or any day of an avoidance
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
  if (!avoid && due && date === due) {
    const plan = planActOn(series, null, state === 'skipped' ? { kind: 'skip' } : { kind: 'complete', tiny: state === 'tiny' }, tasks, now, today)
    if (!plan) return 'invalid_input'
    if (plan.end) return [{ entity: 'task', entityId: series.id, patch: { completed_at: now } }]
    return withNote(plan.changes, plan.recordId)
  }
  if (!avoid && due && date === today && due < today) {
    if (!habitTarget(series) && todayScheduled(series, tasks, today)) {
      const cs = planTodayLog(series, tasks, state, now, today)
      if (!cs) return 'invalid_input'
      if (cs.length === 1 && cs[0].entityId === series.id) return cs
      return withNote(cs, occurrenceId(pieceFor(series, tasks, today).id, today))
    }
    const plan = planActOn(series, null, state === 'skipped' ? { kind: 'skip' } : { kind: 'complete', tiny: state === 'tiny' }, tasks, now, today)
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
 * recorded since (an early check-in), only the record goes. With no today record,
 * a completed future current occurrence rolls back to its own date
 * (habit-early-rollback D2). Null when there is nothing to take back, and for an
 * amount habit, whose day follows its tallies.
 */
export function planUncheck(series: Task, tasks: readonly Task[], today: string, now: number): Change[] | null {
  if (!isOpenHabit(series) || habitGoal(series) > 0) return null
  const piece = pieceFor(series, tasks, today)
  const id = occurrenceId(piece.id, today)
  const record = tasks.find((x) => x.id === id && !x.deleted_at)
  if (!record?.completed_at || record.skipped) {
    // No today record: roll back an early-checked future occurrence to its own date.
    const due = series.due?.date
    if (!due || due <= today) return null
    const ahead = tasks.filter((x) => !x.deleted_at && x.series_id === series.id && x.completed_at && !x.skipped && (recordDate(x) ?? '') > today && (recordDate(x) ?? '') < due)
    const last = ahead.sort((a, b) => ((recordDate(a) ?? '') < (recordDate(b) ?? '') ? -1 : 1)).at(-1)
    if (!last?.id) return null
    const date = recordDate(last) as string
    return [
      { entity: 'task', entityId: last.id, patch: { deleted_at: now } },
      { entity: 'task', entityId: series.id, patch: moveDates(series, date, today) },
    ]
  }
  const changes: Change[] = [{ entity: 'task', entityId: id, patch: { deleted_at: now } }]
  const due = series.due?.date
  if (piece.id !== series.id || !due || due <= today) return changes
  const pieces = new Set(lineageOf(series, tasks).map((p) => p.task.id))
  const later = tasks.some((x) => !x.deleted_at && x.id !== id && !!x.series_id && pieces.has(x.series_id) && (recordDate(x) ?? '') > today)
  if (!later) changes.push({ entity: 'task', entityId: series.id, patch: moveDates(series, today, today) })
  return changes
}
