// The task page at /task/<id> (OpenSpec change task-full-page): how a task opens
// everywhere except a page that keeps a split. It reads the trail the list left
// (taskTrail.ts) for "4 / 12", j and k and the way back; opened from a link or a
// reload there is no trail, and Back goes to the task's own list with it selected.
import { Suspense, useEffect, useState, type ComponentType, type LazyExoticComponent } from 'react'
import { preloadable } from '../lib/lazy'
import { useHabitsEnabled } from '../lib/habitPrefs'
import { useSubtasks, useTask } from '../lib/localData'
import type { Task, User } from '../lib/types'
import { PageBody, Skeleton } from '../ui'
import { closePanel } from './panel'
import { useTaskDetailData } from './PanelHost'
import { navigate, parseRoute } from './router'
import { selectTask } from './signals'
import { leaveTaskPage, openTaskPage, stepTask, trailNeighbour, trailPosition, useTaskTrail } from './taskTrail'
import type { TaskPageViewProps } from './task-detail/taskPageProps'
import { t } from '../lib/i18n'

// The page's view is not on the first screen: fetched once the app is idle (Shell's preloadScreens).
const TaskPageView = preloadable(() => import('./task-detail/TaskPageView').then((m) => ({ default: m.TaskPageView })))
export const preloadTaskPage = TaskPageView.preload
const HabitPage = preloadable(() => import('./habits/HabitPage').then((m) => ({ default: m.HabitPage })))
export const preloadHabitPage = HabitPage.preload

export function TaskPage({ id, user, asTask = false, View = TaskPageView }: {
  id: string; user?: Pick<User, 'id'>; asTask?: boolean
  /** What draws the page: the desktop page, or the phone's while the phone UI is on (phone-ui-trial D2). */
  View?: ComponentType<TaskPageViewProps> | LazyExoticComponent<ComponentType<TaskPageViewProps>>
}) {
  const habitsOn = useHabitsEnabled()
  // Whether the task was a habit when it opened: one made a habit here (Track as a habit) stays on its task page.
  const [openedAs, setOpenedAs] = useState<{ id: string; habit: boolean } | null>(null)
  const data = useTaskDetailData()
  const task = useTask(id)
  const trail = useTaskTrail()
  // A subtask's siblings, in the order its parent lists them: the page steps through them
  // when it was not opened from a list that holds it (GitHub issue #2135).
  const siblings = useSubtasks(task?.parent_id ?? '')
  // The page replaces the panel; nothing stays open in the slot behind it.
  useEffect(() => closePanel(), [id])

  // Without a trail: the task's list (its project, or the Inbox) with the task selected.
  const back = () => leaveTaskPage(id, () => {
    selectTask.set(id)
    navigate(task?.project_id ? { view: 'project', id: task.project_id } : { view: 'inbox' })
  })

  // Opened from the task's own project: that crumb is the way back, not a second one before it.
  const fromRoute = trail ? parseRoute(trail.from) : null
  const fromProject = !!task?.project_id && fromRoute?.view === 'project' && fromRoute.id === task.project_id

  if (task === undefined) return <PageBody width="list"><div className="py-6"><Skeleton shape="line" count={4} label={t('Loading task')} /></div></PageBody>
  if (task === null || task.deleted_at) {
    return (
      <PageBody width="list">
        <p className="py-6 text-body text-muted">{t('This task no longer exists.')}{' '}<button className="underline" onClick={() => navigate({ view: 'inbox' })}>{t('Go to Inbox')}</button></p>
      </PageBody>
    )
  }
  if (openedAs?.id !== id) setOpenedAs({ id, habit: !!task.habit })
  // An open habit series shows its habit page (habits-polish D3); ?as=task, the page's Open as a task, the task page.
  if (habitsOn && !asTask && (openedAs?.id === id ? openedAs.habit : !!task.habit) && task.habit && !task.series_id) return <Suspense fallback={null}><HabitPage key={id} id={id} /></Suspense>
  return (
    <View key={id} taskId={id} userId={user?.id} readOnly={data.readOnly(task)} projects={data.projects} labelMap={data.labelMap}
      onOpen={(next) => openTaskPage(next)}
      nav={siblingNav(id, trailPosition(id), siblings, {
        position: trailPosition(id),
        hasPrev: !!trailNeighbour(id, -1),
        hasNext: !!trailNeighbour(id, 1),
        onStep: (step) => { stepTask(id, step) },
        onBack: back,
        backLabel: trail?.label ?? '',
        fromProject,
      })} />
  )
}

/**
 * The page's steps: the list's (the trail) when the task is in it, else its siblings
 * under the same parent, so a subtask opened from its parent steps to the next one
 * (GitHub issue #2135); a lone subtask has no arrows.
 */
function siblingNav(id: string, inTrail: ReturnType<typeof trailPosition>, siblings: readonly Pick<Task, 'id'>[], nav: TaskPageViewProps['nav']): TaskPageViewProps['nav'] {
  if (inTrail) return nav
  const index = siblings.findIndex((s) => s.id === id)
  if (index < 0 || siblings.length < 2) return nav
  return {
    ...nav,
    position: { index, total: siblings.length },
    hasPrev: index > 0,
    hasNext: index < siblings.length - 1,
    onStep: (step) => {
      const next = siblings[index + step]
      if (next) openTaskPage(next.id, undefined, true)
    },
  }
}

