// The calendar's tasks with each habit logged part-way through its day at its next reminder time (GitHub issue #3903).
import { useMemo } from 'react'
import { withHabitTimes } from '../../lib/habitCalendar'
import { useHabitTallies, useRemindersOf } from '../../lib/localData'
import type { Task } from '../../lib/types'

export function useHabitTimes(tasks: Task[]): Task[] {
  const ids = useMemo(() => tasks.filter((t) => t.habit && t.due?.time).map((t) => t.id).sort().join(','), [tasks])
  const reminders = useRemindersOf(ids)
  const tallies = useHabitTallies()
  return useMemo(() => (ids ? withHabitTimes(tasks, reminders, tallies) : tasks), [ids, tasks, reminders, tallies])
}
