// What the docked panel and the task page share (OpenSpec change task-full-page,
// design D5): the live task and its relatives, the title draft that a change from
// another device does not overwrite, the actions of the header menu, task pages'
// publish state, and the `panel` keys (1–4, y, Shift+K) while focus is inside.
import { useFeature } from '../../lib/features'
import { type RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { openAssistantWith, useAssistantStatus } from '../../lib/assistantStatus'
import { useSubtasks, useTask, useMembershipMapOrLoading } from '../../lib/localData'
import { useParentChain } from '../../lib/taskPath'
import { markTaskNotificationsRead } from '../../lib/notifications'

import { roleOf } from '../../lib/sharing'
import { useSharing } from '../../lib/sharingFeature'
import { progressOf } from '../../lib/subtasks'
import type { EditPlan } from '../../lib/nlp/edit'
import type { Label, Priority, Project, Task } from '../../lib/types'
import { toggleTracking } from '../../lib/timeEntries'
import { useOnline } from '../../lib/online'
import { t } from '../../lib/i18n'
import { act } from '../actionError'
import { useShortcutScope } from '../shortcuts'
import { commitTitleEdit } from '../titleEdit'
import { completeWithUndo, deleteWithUndo } from '../undoable'
import { useTaskPageStatus } from './taskPageStatus'
import { useCopy } from '../../ui'
import { priorityUndoable, skipOccurrence } from '../../lib/undoActions'

/** The panel and page title grow with the text up to this many lines, then scroll. */
export const TITLE_LINES = 8

/** The height of a title field: the whole text, capped at TITLE_LINES. */
export function titleBoxHeight(scrollHeight: number, lineHeight: number): { height: number; scrolls: boolean } {
  const line = Number.isFinite(lineHeight) && lineHeight > 0 ? lineHeight : 20
  const max = Math.ceil(line * TITLE_LINES)
  return { height: Math.min(scrollHeight, max), scrolls: scrollHeight > max }
}

function fitTitleBox(el: HTMLTextAreaElement): number {
  const width = el.clientWidth
  el.style.height = 'auto'
  const box = titleBoxHeight(el.scrollHeight, parseFloat(getComputedStyle(el).lineHeight))
  el.style.height = `${box.height}px`
  el.style.overflowY = box.scrolls ? 'auto' : 'hidden'
  return width
}

/** The link that opens a task in the app: its page (task-full-page). */
export function taskLink(id: string, origin = typeof location === 'undefined' ? '' : location.origin): string {
  return `${origin}/task/${encodeURIComponent(id)}`
}

export interface TaskDetailInput {
  taskId: string
  /** The task as already read, used until this hook's own read arrives. */
  initial?: Task
  readOnly: boolean
  projects: Project[]
  labelMap: Map<string, Label>
  onClose: () => void
  onOpen?: (id: string) => void
  onToggleComplete?: (task: Task) => void
  /** The element the `panel` keys apply inside. */
  scope: RefObject<HTMLElement | null>
}

export function useTaskDetail({ taskId, initial, readOnly, projects, labelMap, onClose, onOpen, onToggleComplete, scope }: TaskDetailInput) {
  const assistant = useAssistantStatus()
  const live = useTask(taskId)
  const task = live === undefined && initial?.id === taskId ? initial : live
  const [title, setTitle] = useState('')
  const { copy, copied, reset: resetCopied } = useCopy()
  const children = useSubtasks(taskId)
  const parent = useTask(task?.parent_id)
  const parents = useParentChain(task)
  const series = useTask(task?.series_id)
  const progress = useMemo(() => progressOf({ id: taskId }, children), [taskId, children])
  const memberships = useMembershipMapOrLoading()
  // Task pages (task-pages): the task's owner, or the owner and admins of its shared
  // project, publish a top-level task; the status comes from the server when online.
  const role = memberships ? roleOf(task?.project_id, memberships) : null
  const canPublish = !!task && !task.parent_id && !readOnly && (role === 'owner' || role === 'admin')
  const sharing = useSharing().inProject(task?.project_id)
  const { status: pageStatus } = useTaskPageStatus(taskId, canPublish)
  const [pageDialog, setPageDialog] = useState(false)
  const online = useOnline()

  // The stored title the draft started from, and whether the field has focus: a
  // change from another device does not overwrite a title being typed
  // (client-sync-robustness); the draft is committed on blur as usual.
  const titleBase = useRef('')
  const titleField = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null)
  // Labels for `@` in the title (smart-title-tokens).
  const labelList = useMemo(() => [...labelMap.values()], [labelMap])
  useEffect(() => {
    if (!task) return
    const focused = !!titleField.current && titleField.current === document.activeElement
    if (focused && title !== titleBase.current) return
    titleBase.current = task.title
    setTitle(task.title)
  }, [task?.id, task?.title]) // eslint-disable-line react-hooks/exhaustive-deps -- reacts to the stored title only; the draft is read, not a trigger
  // Another task: its link is not the one copied.
  useEffect(() => { resetCopied() }, [taskId, resetCopied])
  // The title grows with its text (up to eight lines). Widening the panel reflows it.
  useLayoutEffect(() => {
    const el = titleField.current
    if (!(el instanceof HTMLTextAreaElement)) return
    let width = fitTitleBox(el)
    if (typeof ResizeObserver !== 'function') return
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === width) return
      width = fitTitleBox(el)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [title, task?.id])
  // Opening a task reads its notifications (task-assignment); works offline.
  useEffect(() => {
    void markTaskNotificationsRead(taskId)
  }, [taskId])

  // Time tracking off in the current workspace: `y` does nothing (workspace-feature-switches D4).
  const tracking = useFeature('time-tracking')
  // The `panel` scope while focus is inside (keyboard-shortcuts "Innermost scope
  // wins"): 1–4 set the open task's priority, y tracks time, Shift+K skips its occurrence.
  useShortcutScope('panel', {
    'panel.priority': (_event, _shortcut, chord) => {
      if (!task || readOnly) return false
      act(priorityUndoable(task.id, Number(chord.key) as Priority))
    },
    'panel.track': () => {
      if (!task || readOnly || task.deleted_at || !tracking) return false
      act(toggleTracking(task.id, { canStart: !task.completed_at }))
    },
    'panel.skip': () => {
      if (!task || readOnly || !task.recurrence) return false
      act(skipOccurrence(task.id))
    },
    'panel.parent': () => {
      if (!parent || parent.deleted_at || !onOpen) return false
      onOpen(parent.id)
    },
  }, { within: () => scope.current })

  // A committed title (smart-title-tokens D5): a plain rename as before; what the edit typed
  // (a date, a priority, #project, @label…) applied as one undoable change.
  const commitTitle = (plan: EditPlan) => {
    if (!task) return
    const next = plan.patch.title ?? task.title
    titleBase.current = next
    setTitle(next)
    act(commitTitleEdit(task, plan, labelList, (id) => projects.find((p) => p.id === id)?.name ?? t('the project')).then((id) => { if (id !== task.id) onOpen?.(id) }))
  }
  const toggle = (tk: Task) => (onToggleComplete ? onToggleComplete(tk) : act(completeWithUndo(tk.id, !tk.completed_at)))
  const remove = () => { if (task) { act(deleteWithUndo(task.id)); onClose() } }
  const copyLink = () => {
    if (task) void copy(taskLink(task.id))
  }
  // assistant-skills: "Break this down" runs the skill with this task as its subject.
  const breakDown = () => { if (task) openAssistantWith({ skill: 'break-down', text: t.plain('Break down “{title}”', { title: task.title }), selected: [task.id] }) }
  // assistant-in-context: Rewrite this and Find a slot run their skill on this task and send at once.
  const rewrite = () => { if (task) openAssistantWith({ skill: 'rewrite-task', text: t.plain('Rewrite “{title}”', { title: task.title }), selected: [task.id], send: true }) }
  const findSlot = () => { if (task) openAssistantWith({ skill: 'find-slot', text: t.plain('Find a slot for “{title}”', { title: task.title }), selected: [task.id], send: true }) }

  return {
    task, title, setTitle, titleField, labelList, commitTitle, toggle, remove, copyLink, copied, breakDown, rewrite, findSlot,
    children, parent, parents, series, progress, memberships, canPublish: canPublish && (sharing || !!pageStatus), pageStatus, pageDialog, setPageDialog, online,
    assistantAvailable: !!assistant?.available,
  }
}

export type TaskDetailModel = ReturnType<typeof useTaskDetail>
