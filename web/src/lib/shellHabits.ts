// The Habits widget's data (OpenSpec change iphone-habits-widget D1): today's habits in the
// Habits screen's order, each with today's state, an amount habit's amount, goal and step,
// and the seven days of this week, plus how many of today's due habits are kept. As the
// Habits screen reads them, from the device's rows: no streak and no failure colour, so a
// missed day reads as nothing done, never red.
import { dayProgress } from './habitDay'
import { habitHex } from './habitHue'
import { compareHabitsIn, habitRank } from './habitOrder'
import { continuedIds, habitDays, habitGoal, habitRowsOf, habitStep, isAvoidHabit, isGraduated, isOpenHabit, periodStart, shownState, type DayState, type HabitOptions } from './habits'
import { addDaysISO } from './dates'
import type { ShellWidgetHabit, ShellWidgetHabitDay, ShellWidgetHabits } from '../generated/bridge'
import type { Project, Task } from './types'

const ROWS = 20

/** A day as the widget draws it: done, some of an amount, still to do, a rest, or nothing asked. */
export function widgetHabitDay(state: DayState): ShellWidgetHabitDay {
  switch (state) {
    case 'done': case 'tiny': return 'done'
    case 'partial': return 'partial'
    case 'pending': return 'open'
    case 'skipped': case 'rest': return 'rest'
    // A missed or slipped day shows as a day without a check-in: the widget never blames.
    default: return 'none'
  }
}

/**
 * The habits of the widget: the open, non-graduated habits (avoidance habits stay out, as on
 * Today), in the person's own order. Locked: the counts only.
 */
export function shellHabits(tasks: readonly Task[], projects: readonly Pick<Project, 'id' | 'color'>[], today: string, locked: boolean, manualOrder: unknown, opts: HabitOptions): ShellWidgetHabits {
  const rowsOf = habitRowsOf(tasks)
  const continued = continuedIds(tasks)
  const habits = tasks
    .filter((x) => isOpenHabit(x) && !continued.has(x.id) && !isGraduated(x) && !isAvoidHabit(x))
    .sort(compareHabitsIn(habitRank(manualOrder)))
  const { kept, due } = dayProgress(habits, rowsOf, today, today, opts)
  if (locked) return { kept, due }
  const colours = new Map(projects.map((p) => [p.id, p.color]))
  const weekStart = periodStart(today, 'week', opts.weekStart ?? 1)
  const rows: ShellWidgetHabit[] = habits.slice(0, ROWS).map((x) => {
    const days = habitDays(x, rowsOf(x), weekStart, addDaysISO(weekStart, 6), today, opts)
    const cell = days.find((d) => d.date === today)
    const goal = habitGoal(x)
    return {
      id: x.id,
      title: (x.title ?? '').slice(0, 200),
      color: habitHex(x, x.project_id ? colours.get(x.project_id) : null),
      today: widgetHabitDay(cell ? shownState(cell, today) : 'blank'),
      ...(goal ? { amount: cell?.amount ?? 0, goal, step: habitStep(x) } : {}),
      // Days still to come read as nothing asked yet.
      week: days.map((d) => (d.date > today ? 'none' : widgetHabitDay(shownState(d, today)))),
    }
  })
  return { kept, due, weekStart, rows }
}
