// The shell's panel slot (OpenSpec change ux-overhaul, design D1): the one place
// the task detail panel is rendered. It owns the panel's data (projects, labels,
// memberships) so every view, and the palette, notifications and reminders, open
// a task the same way.
import { type ReactNode, Suspense, useEffect, useMemo, useState } from 'react'
import { lazy, preloadable } from '../lib/lazy'
import { t } from '../lib/i18n'
import { useHabitsEnabled } from '../lib/habitPrefs'
import { useLabels, useMembershipMap, useProjects, useTask, useUserPrefsRow } from '../lib/localData'
import { readTaskOpen } from '../lib/userPrefs'
import { roleOf } from '../lib/sharing'
import type { Task, User } from '../lib/types'
import { Skeleton, useMediaQuery } from '../ui'
import { closePanel, closeTaskPanel, openTaskPanel, setTaskDialogChosen, SPLIT_EMPTY_QUERY, SPLIT_QUERY, usePanel, usePanelHandlers, usePanelInDialog, useSplitEmptyPane, useSplitKind } from './panel'
import { navigate } from './router'
import { PanelResizeHandle, SidePanelClose } from './sidePanel'
import { useTabletUi } from './tablet'

// The centred dialog's frame (task-dialog), loaded the first time a task opens in it.
const TaskDialog = lazy(() => import('./task-detail/TaskDialog'))
// The task's details are not on the first screen: fetched once the app is idle (Shell's
// preloadScreens), so a click opens them at once, with the pane's skeleton until then.
const TaskDetail = preloadable(() => import('./TaskDetail').then((m) => ({ default: m.TaskDetail })))
export const preloadTaskDetail = TaskDetail.preload

/** The data every task detail needs (the panel and the expanded page share it). */
export function useTaskDetailData() {
  const projects = useProjects()
  const labels = useLabels()
  const labelMap = useMemo(() => new Map(labels.map((l) => [l.id, l])), [labels])
  const memberMap = useMembershipMap()
  const readOnly = (task: Task) => roleOf(task.project_id, memberMap) === 'viewer'
  return { projects, labelMap, readOnly }
}

export function PanelHost({ user }: { user?: Pick<User, 'id'> }) {
  const occupant = usePanel()
  const handlers = usePanelHandlers()
  const taskId = occupant?.kind === 'task' ? occupant.id : null
  const { projects, labelMap, readOnly } = useTaskDetailData()
  // undefined while loading, null when the task does not exist.
  const task = useTask(taskId)
  // A split page with nothing docked keeps its pane ("No task selected", inbox-split D2).
  const empty = useSplitEmptyPane()
  const kind = useSplitKind()
  // "Open tasks: In a dialog" (task-dialog D1): panel.ts opens tasks in the dialog while it is chosen.
  const prefs = useUserPrefsRow()
  const dialogChosen = readTaskOpen(prefs) === 'dialog'
  useEffect(() => { setTaskDialogChosen(dialogChosen) }, [dialogChosen])
  const inDialog = usePanelInDialog()
  const wide = useMediaQuery(SPLIT_QUERY)
  // The Inbox's split shows "No task selected" only with room for it (task-list-width D4).
  // The side panel someone chose keeps its empty pane; the default one (task_open never set)
  // takes no room until a task is chosen, so the list keeps the whole width (calm-panel-room).
  const roomy = useMediaQuery(SPLIT_EMPTY_QUERY)
  // A touch tablet has no docked pane: a task floats over the list (calm-mobile).
  const tablet = useTabletUi()
  const emptyShown = !!empty && wide && !tablet && (kind === 'panel' ? prefs?.task_open === 'panel' : roomy)

  // While the next task reads from the database the panel keeps the one it shows, so
  // switching tasks never empties the slot for a frame and the list beside it never
  // widens and narrows again (a flicker, GitHub issue 383).
  const [held, setHeld] = useState<Task | null>(null)
  if (task && task !== held) setHeld(task)
  if (!taskId && held) setHeld(null)
  const shownTask = task ?? (task === undefined && taskId ? held : null)

  // The panel slides in only when it opens from closed: when the slot was not on screen,
  // neither a task nor the empty pane. Switching tasks or filling the empty pane never
  // replays it (web-app "Overlay motion", motion-v2 D5, GitHub issue 442).
  const visible = occupant?.kind === 'task' ? !!shownTask || emptyShown : !occupant && emptyShown
  const shown = occupant?.kind === 'task' ? occupant.id : null
  const [prevShown, setPrevShown] = useState<string | null>(null)
  const [wasVisible, setWasVisible] = useState(false)
  const [enteredFor, setEnteredFor] = useState<string | null>(null)
  if (shown !== prevShown) {
    setPrevShown(shown)
    setEnteredFor(shown && !prevShown && !wasVisible ? shown : null)
  }
  if (visible !== wasVisible) setWasVisible(visible)

  // A task that is gone (deleted here or elsewhere) leaves the slot.
  useEffect(() => {
    if (taskId && (task === null || task?.deleted_at)) closePanel()
  }, [taskId, task])
  // An open habit series opens its own page instead (habits-polish D3).
  const habitsOn = useHabitsEnabled()
  // Only a task that was a habit when it opened: one made a habit in the panel stays there.
  const [openedAs, setOpenedAs] = useState<{ id: string; habit: boolean } | null>(null)
  if (task && taskId && openedAs?.id !== taskId) setOpenedAs({ id: taskId, habit: !!task.habit })
  const wasHabit = openedAs?.id === taskId ? openedAs.habit : !!task?.habit
  const habit = !!task && habitsOn && wasHabit && !!task.habit && !task.series_id && !task.deleted_at
  useEffect(() => {
    if (habit && taskId) { closePanel(); navigate({ view: 'habits', id: taskId }) }
  }, [habit, taskId])

  const emptyPane = emptyShown && empty ? <SplitPane side={kind === 'panel'}>{empty()}</SplitPane> : null
  if (!occupant) return emptyPane
  if (occupant.kind === 'custom') return <>{occupant.render()}</>
  // The first task after the empty pane is still reading, or turned out not to exist and
  // is about to leave: the pane stays until a task replaces it in one step, so the slot
  // never disappears for a frame (GitHub issue 442).
  if (!shownTask || habit) return emptyPane
  const detail = (
    <TaskDetail
      // Remount per task so pickers and drafts never show the previous task's data.
      key={shownTask.id}
      taskId={shownTask.id}
      initial={shownTask}
      userId={user?.id}
      readOnly={readOnly(shownTask)}
      projects={projects}
      labelMap={labelMap}
      onClose={closePanel}
      onDismiss={closeTaskPanel}
      onOpen={openTaskPanel}
      onToggleComplete={handlers.toggleComplete}
      entering={shownTask.id === enteredFor}
      variant={inDialog ? 'dialog' : 'panel'}
    />
  )
  if (inDialog) return <Suspense fallback={null}><TaskDialog onClose={closePanel}>{detail}</TaskDialog></Suspense>
  return <Suspense fallback={<SplitPane side={kind === 'panel'}><div className="p-4"><Skeleton shape="line" count={4} label={t('Loading task')} /></div></SplitPane>}>{detail}</Suspense>
}

/** The slot's frame while a split page has no task docked: where the docked task will stand. */
function SplitPane({ children, side }: { children: ReactNode; side: boolean }) {
  return (
    <aside aria-label={t('Task details')} data-split-empty
      className="relative hidden min-w-0 flex-col border-s border-default bg-surface min-[56.25rem]:flex min-[56.25rem]:w-(--panel-w)">
      <PanelResizeHandle />
      {/* The side panel closes from its empty pane too (task-side-panel D8); the Inbox's split has no Close here. */}
      {side && <SidePanelClose />}
      {children}
    </aside>
  )
}
