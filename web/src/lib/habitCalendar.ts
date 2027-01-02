// A habit reminded several times a day moves on the calendar as it is logged (GitHub issue #3903):
// with a daily amount, each logged step moves its block to the next reminder time of the day,
// until the goal is met. Only what the calendar draws moves: the habit's own due time stays.
import { amountsOf, habitGoal, habitStep } from './habits'
import { remindAlsoOf } from './habitActions'
import type { HabitTally, Reminder, Task } from './types'

/**
 * The time `series` is drawn at on `date`: its due time, then its later reminder times,
 * one per logged step (the amount logged that day over the habit's step). Null when it
 * does not move: not a habit with a daily amount and later times, or not on that day.
 */
export function habitTimeOn(series: Task, reminders: readonly Reminder[], tallies: readonly HabitTally[], date: string): string | null {
  const time = series.due?.time
  const goal = habitGoal(series)
  if (!series.habit || !time || !goal || series.due?.date !== date || series.completed_at) return null
  const later = remindAlsoOf(series, reminders)
  if (!later.length) return null
  const logged = amountsOf(new Set([series.id]), tallies).get(date) ?? 0
  if (logged <= 0 || logged >= goal) return null
  const steps = Math.floor(logged / habitStep(series))
  return steps > 0 ? later[Math.min(steps, later.length) - 1] : null
}

/** The calendar's tasks with each logged habit at its current time, as copies; the others as they are. */
export function withHabitTimes(tasks: readonly Task[], reminders: readonly Reminder[], tallies: readonly HabitTally[]): Task[] {
  if (!tallies.length) return tasks as Task[]
  return tasks.map((task) => {
    const at = task.habit && task.due ? habitTimeOn(task, reminders, tallies, task.due.date) : null
    return at && task.due ? { ...task, due: { ...task.due, time: at } } : task
  })
}
