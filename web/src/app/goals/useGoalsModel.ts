// Live local data for Goals (OpenSpec change goals): reads goals, links, metric
// entries, tasks, projects and labels through lib hooks and evaluates progress offline.
import { useMemo } from 'react'
import { useAllLabels, useAllProjects, useGoalLinkRows, useGoalMetricEntryRows, useGoalRows } from '../../lib/localData'
import { evaluateGoal, type GoalEvalContext, type GoalEvaluation, type GoalPeriod } from '../../lib/goals'
import { useLiveTasks } from '../../lib/liveTasks'
import type { Goal, Task } from '../../lib/types'
import { useHabitOptions } from '../habits/useHabitOptions'

const EMPTY_TASKS: Task[] = []

export function useGoalsModel(today: string) {
  const goals = useGoalRows()
  const links = useGoalLinkRows()
  const entries = useGoalMetricEntryRows()
  const projects = useAllProjects()
  const labels = useAllLabels()
  const tasks = useLiveTasks() ?? EMPTY_TASKS
  const habitOpts = useHabitOptions()

  const ctx = useMemo<GoalEvalContext>(() => ({
    goals, links, entries, tasks, projects, labels, habitOpts,
  }), [goals, links, entries, tasks, projects, labels, habitOpts])

  const live = useMemo(() => goals.filter((g) => !g.deleted_at).sort((a, b) => a.position - b.position || a.title.localeCompare(b.title)), [goals])
  const open = useMemo(() => live.filter((g) => !g.done_at), [live])
  const completed = useMemo(() => live.filter((g) => g.done_at > 0), [live])
  const pinnedToToday = useMemo(() => open.filter((g) => g.pinned_to_today), [open])
  const habitLinked = useMemo(() => {
    const habitGoalIds = new Set(links.filter((l) => !l.deleted_at && l.target_kind === 'habit').map((l) => l.goal_id))
    return open.filter((g) => habitGoalIds.has(g.id))
  }, [open, links])

  const evaluate = (goal: Goal, period: GoalPeriod = 'whole'): GoalEvaluation => evaluateGoal(goal, ctx, period, today)

  return { goals: live, open, completed, pinnedToToday, habitLinked, links, entries, ctx, evaluate }
}
