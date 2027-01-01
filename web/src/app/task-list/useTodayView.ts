// Today also shows a saved view (GitHub issue #3273, OpenSpec change today-also-shows):
// the chosen view's open tasks, worked out only on Today.
import { useMemo } from 'react'
import { useAllLabels, useLiveSections, useProjects, useUserPrefsRow } from '../../lib/localData'
import { setTodayView, todayViewOf, todayViewTasks } from '../../lib/todayViewPref'
import { setStartTimeHolds, startTimeHolds } from '../../lib/startTimeHold'
import type { Task } from '../../lib/types'
import { isDashboard } from '../../lib/views'
import { act } from '../actionError'
import { useFieldDefs } from '../useFields'
import { useAssigneeDirectory, useViews } from '../useViews'

export function useTodayView(on: boolean, tasks: readonly Task[], today: string): { name: string; tasks: readonly Task[] } | undefined {
  const row = useUserPrefsRow()
  const views = useViews()
  const labels = useAllLabels()
  const projects = useProjects()
  const sections = useLiveSections()
  const fields = useFieldDefs()
  const directory = useAssigneeDirectory()
  const view = on ? todayViewOf(row, views) : null
  return useMemo(() => {
    if (!view) return undefined
    const list = todayViewTasks(view, { today, labels, projects, tasks: tasks as Task[], sections, fields, ...directory })
    return list.length ? { name: view.name, tasks: list } : undefined
  }, [view, today, labels, projects, tasks, sections, fields, directory])
}

/** Today's Also show option (today-also-shows): the saved list views to pick from, and the account's choice. */
export function useTodayViewOption(on: boolean): { value: string; views: readonly { id: string; name: string }[]; onChange: (id: string) => void } | undefined {
  const row = useUserPrefsRow()
  const views = useViews()
  return useMemo(() => on ? {
    value: todayViewOf(row, views)?.id ?? '',
    views: views.filter((v) => !isDashboard(v)).map((v) => ({ id: v.id, name: v.name })),
    onChange: (id: string) => act(setTodayView(id)),
  } : undefined, [on, row, views])
}

/** Today's Hide until start time (#3195, start-time-due-today): the account's choice, off by default. */
export function useStartHoldOption(on: boolean): { on: boolean; onChange: (on: boolean) => void } | undefined {
  const row = useUserPrefsRow()
  return useMemo(() => on ? { on: startTimeHolds(row), onChange: (next: boolean) => act(setStartTimeHolds(next)) } : undefined, [on, row])
}
