// Today's habits on a phone (OpenSpec change calm-mobile, phone-ui "Habits as one row on
// Today"): one row, "Habits" and how many are kept today ("1 of 3"), that opens the
// Habits screen, where each habit shows its full name. Long habit names never squeeze
// into small cards here. The same habits as the wide strip (stripHabits), so both
// count alike; up to three marks in the habits' hues lead the row. Once all are kept the
// row moves to the end of the list, under Done today (habits-kept-below, #3422).
import { useMemo } from 'react'
import { useTaskFeature } from '../../lib/allWorkspaces'
import { habitRowsOf, threadDays } from '../../lib/habits'
import { t } from '../../lib/i18n'
import type { Project, Task } from '../../lib/types'
import { Icon } from '../../ui'
import { navigate } from '../../app/router'
import { DayMark, habitHue, habitsPlace, stripHabits, useHabitOptions, type HabitsPlace } from '../../app/habits/TodayStrip'

const MARKS = 3

export function TodayHabitsRow({ tasks, projects, today, place = 'top' }: { tasks: readonly Task[]; projects: readonly Project[]; today: string; place?: HabitsPlace }) {
  const taskOn = useTaskFeature()
  const opts = useHabitOptions()
  const habits = useMemo(() => stripHabits(tasks, today, opts).filter((h) => taskOn(h.task, 'habits')), [tasks, today, opts, taskOn])
  const marks = useMemo(() => {
    const rowsOf = habitRowsOf(tasks)
    const colours = new Map(projects.map((p) => [p.id, p.color]))
    return habits.slice(0, MARKS).map(({ task, kept }) => ({
      id: task.id,
      hue: habitHue(task, task.project_id ? colours.get(task.project_id) : null),
      state: kept ? threadDays(task, rowsOf(task), today, opts).at(-1)?.state ?? 'done' : 'pending' as const,
    }))
  }, [habits, tasks, projects, today, opts])
  if (habits.length === 0 || habitsPlace(habits) !== place) return null
  const kept = habits.filter((h) => h.kept).length
  const count = t('{done} of {total}', { done: kept, total: habits.length })
  return (
    <button type="button" onClick={() => navigate({ view: 'habits' })} data-today-habits data-habits-row
      className="mb-3 flex min-h-14 w-full items-center gap-3 rounded-phone-card bg-surface px-4 py-2.5 text-start hover:bg-hover dark:bg-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
      <span aria-hidden className="flex shrink-0 -space-x-1.5">
        {marks.map((m) => <span key={m.id} data-hue={m.hue} className="rounded-full ring-2 ring-surface dark:ring-raised"><DayMark state={m.state} later={false} /></span>)}
      </span>
      <span className="min-w-0 flex-1 text-body font-semibold text-strong">{t('Habits')}</span>
      <span className="shrink-0 text-body text-muted tabular-nums" data-habits-count>{count}</span>
      <Icon name="chevron-right" className="shrink-0 text-faint" />
    </button>
  )
}
