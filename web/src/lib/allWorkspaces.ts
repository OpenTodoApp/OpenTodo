// All workspaces (OpenSpec change all-workspaces): Today, Upcoming and the Calendar
// over every counted workspace. The partition itself is in workspaces.ts
// (readWorkspaceState, tasksIn); here are the parts a view needs on top of it:
// which workspace a shown task belongs to (its project chip, its own feature
// switches), the Calendar's extra filter (D5) and the Settings switch (D3).
import { useCallback, useMemo } from 'react'
import { db } from './db'
import { featureOn, useFeatures, type FeatureId } from './features'
import { everyTask, taskIndexOf, useLiveTasks, useTasksOfEveryWorkspace } from './liveTasks'
import { useProjectsOfEveryWorkspace, useWorkspaceState } from './localData'
import { mutate } from './ops'
import { resettable } from './moduleState'
import type { Project, Task, Workspace } from './types'
import { allHiddenValue, Partition, type TaskLike, type WorkspaceState } from './workspaces'

/** Shows or leaves out one workspace in All workspaces: one `user_prefs` op, offline first (D3). */
export async function setShownInAll(workspaceId: string, shown: boolean): Promise<void> {
  const row = await db.userPrefs.get('me')
  await mutate('user_prefs', 'me', { all_workspaces_hidden: allHiddenValue(row, workspaceId, !shown) })
}

export type WorkspaceOf = (task: TaskLike) => Workspace | undefined

// One lookup per snapshot of the state, the projects and the tasks, shared by every row.
let cached: { state: WorkspaceState; projects: readonly Project[]; tasks: readonly Task[]; of: WorkspaceOf } | null = null
resettable('allWorkspaces', () => { cached = null })

/** The workspace of a task among every workspace's rows. */
export function workspaceOfTasks(state: WorkspaceState, projects: readonly Project[], tasks: readonly Task[]): WorkspaceOf {
  if (cached && cached.state === state && cached.projects === projects && cached.tasks === tasks) return cached.of
  const p = new Partition(state.defaultId, state.list.map((w) => w.id), projects, tasks)
  const byId = new Map(state.list.map((w) => [w.id, w]))
  const of: WorkspaceOf = (task) => byId.get(p.taskRow(task))
  cached = { state, projects, tasks, of }
  return of
}

const NO_ROWS: Task[] = []

/** In All workspaces, the workspace of a shown task (live); null in one workspace, where every task is the current one's. */
export function useWorkspaceOfTask(): WorkspaceOf | null {
  const state = useWorkspaceState()
  const projects = useProjectsOfEveryWorkspace()
  const tasks = useTasksOfEveryWorkspace() ?? NO_ROWS
  return state.all ? workspaceOfTasks(state, projects, tasks) : null
}

/**
 * In All workspaces, the workspace of one row's task; undefined otherwise. For rows: it
 * reads the shared snapshot rather than subscribing to it, so a write to another task
 * does not render every row again (the row renders when its own task changes).
 */
export function useTaskWorkspace(task: TaskLike, enabled = true): Workspace | undefined {
  const state = useWorkspaceState()
  const projects = useProjectsOfEveryWorkspace()
  if (!state.all || !enabled) return undefined
  return workspaceOfTasks(state, projects, everyTask.read() ?? NO_ROWS)(task)
}

/** The tasks the Calendar pages show: in All workspaces, only those of counted workspaces with Calendar on (D5). */
export function calendarTasks(state: WorkspaceState, tasks: readonly Task[], of: WorkspaceOf | null): readonly Task[] {
  if (!state.all || !of) return tasks
  const off = state.list.filter((w) => state.shown?.includes(w.id) && !featureOn(w, 'calendar'))
  if (off.length === 0) return tasks
  return tasks.filter((task) => featureOn(of(task), 'calendar'))
}

/** useLiveTasks for the Calendar pages. */
export function useCalendarLiveTasks(): Task[] | undefined {
  const tasks = useLiveTasks()
  const state = useWorkspaceState()
  const of = useWorkspaceOfTask()
  return useMemo(() => (tasks ? (calendarTasks(state, tasks, of) as Task[]) : undefined), [tasks, state, of])
}

/**
 * Whether a feature is on for a task (D5): in All workspaces its own workspace's
 * switch decides, as when it is opened from a link; else the current workspace's.
 */
export function useTaskFeature(): (task: TaskLike | null | undefined, id: FeatureId) => boolean {
  const on = useFeatures()
  const of = useWorkspaceOfTask()
  return useCallback((task, id) => (task && of ? featureOn(of(task), id) : on(id)), [on, of])
}

/** In All workspaces, the id of the workspace of the task `id`, for its panel's feature switches; null otherwise. */
export function useWorkspaceIdOfTask(id: string | null | undefined): string | null {
  const of = useWorkspaceOfTask()
  const every = useTasksOfEveryWorkspace()
  if (!of || !every || !id) return null
  const task = taskIndexOf(every).get(id)
  return task ? of(task)?.id ?? null : null
}

/**
 * Whether a feature is on for every given task's own workspace (D5): a menu acting
 * on tasks follows their workspaces' switches in All workspaces, the current
 * workspace's (`fallback`) otherwise.
 */
export function onForTasks(of: WorkspaceOf | null, tasks: readonly TaskLike[], id: FeatureId, fallback: boolean): boolean {
  if (!of || tasks.length === 0) return fallback
  return tasks.every((task) => featureOn(of(task), id))
}
