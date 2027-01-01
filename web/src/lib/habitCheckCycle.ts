// Device widgets use cycle dates. Keep this calculation with the shell publisher.
import { continuedIds, DAY_MS, dayOf, habitGoal, habitRule, isAvoidHabit, isGraduated, isOpenHabit, isoOf, kept, periodEnd, periodStart, scheduleOf, type HabitStats } from './habits'
import type { Rule } from './recurrence'
import type { Task } from './types'

// Positive check-ins belong to the current piece of each active habit.
export function checkableHabits(tasks: readonly Task[]): Task[] {
  const continued = continuedIds(tasks)
  return tasks.filter((task) => isOpenHabit(task) && !isAvoidHabit(task) && !isGraduated(task) && !continued.has(task.id))
}

/** Most recent check in this range, including the earlier pieces of a split habit. */
function lastHabitCheck(series: Task, rows: readonly Task[], start: string, today: string): { checkedOn?: string; checkedTiny?: boolean } {
  const records = scheduleOf(series, rows)?.records
  let checkedOn: string | undefined
  for (const [date, mark] of records ?? []) {
    if (kept(mark) && date >= start && date <= today && (!checkedOn || date > checkedOn)) checkedOn = date
  }
  if (!checkedOn) return {}
  return { checkedOn, ...(records?.get(checkedOn) === 'tiny' ? { checkedTiny: true } : {}) }
}

/** A check can cover a whole period. Keep separate scheduled days (e.g. Mon and Wed)
 * and daily amounts independently checkable. Interval periods stay in phase with due. */
function checkPeriod(rule: Rule, due: string, today: string, weekStart: number): [string, string] | null {
  if (rule.kind === 'weekday' || (rule.kind === 'weekdays' && (rule.days & (rule.days - 1)) !== 0)) return null
  if (rule.kind === 'monthDay' && rule.monthDays.length > 1) return null
  const interval = rule.kind === 'monthDay' ? 1 : rule.interval ?? 1
  const unit = rule.kind === 'interval' ? rule.unit : rule.kind === 'weekdays' ? 'week'
    : rule.kind === 'nthWeekday' && rule.month ? 'year' : 'month'
  if (unit === 'day' || unit === 'week') {
    if (unit === 'day' && interval === 1) return null
    const size = interval * (unit === 'week' ? 7 : 1)
    const anchor = dayOf(unit === 'week' ? periodStart(due, 'week', weekStart) : due)
    const start = anchor + Math.floor((dayOf(today) - anchor) / size) * size
    return [isoOf(start), isoOf(start + size - 1)]
  }
  const month = (date: string) => Number(date.slice(0, 4)) * 12 + (unit === 'year' ? 0 : Number(date.slice(5, 7)) - 1)
  const size = interval * (unit === 'year' ? 12 : 1)
  const start = month(due) + Math.floor((month(today) - month(due)) / size) * size
  const first = (m: number) => Date.UTC(Math.floor(m / 12), m % 12, 1) / DAY_MS
  return [isoOf(first(start)), isoOf(first(start + size) - 1)]
}

/** The widget needs the real day for Undo, even when it has slid out of the history grid. */
export function habitCheckCycle(series: Task, rows: readonly Task[], today: string, weekStart: number, stats: HabitStats | null): { cycleEnd?: string; checkedOn?: string; checkedTiny?: boolean } {
  const rule = habitRule(series)
  if (!rule || !series.due || habitGoal(series)) return {}
  const period = stats?.period
  const bounds = period
    ? [periodStart(today, period, weekStart), periodEnd(today, period, weekStart)]
    : checkPeriod(rule, series.due.date, today, weekStart)
  if (!bounds) return {}
  const [start, cycleEnd] = bounds
  if (period && !stats.met) return { cycleEnd }
  return { cycleEnd, ...lastHabitCheck(series, rows, start, today) }
}
