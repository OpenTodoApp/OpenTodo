// The task's two dialogs, Version history and Time entries (OpenSpec change
// task-panel-timeline, design D4): asked for by the header menu, the How line's tracked
// time, the palette, or a caller that opens a task for its time entries (Statistics).
// Small and free of components, so a screen can import it without the task panel.
import { openTaskPanel } from '../panel'
import { resettable } from '../../lib/moduleState'
import { onTaskOpening } from '../taskOpenHooks'

export type TaskDialog = 'history' | 'time'

const listeners = new Set<(id: string, dialog: TaskDialog) => void>()
/** The dialog one task opens with, once: a request no open task took yet. */
let once: { id: string; dialog: TaskDialog } | null = null
/** True while `openTaskDialog` itself opens the task, so its own open does not expire `once`. */
let arming = false
resettable('taskDialogOnce', () => { once = null; arming = false })
// Any other open of a task expires a request no task view took (a page that never mounted).
onTaskOpening(() => { if (!arming) once = null })

/** A mounted task view hears requests; it acts only when `id` is the task it shows. */
export function onTaskDialog(fn: (id: string, dialog: TaskDialog) => void): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

/** A task view mounting for `taskId` takes a pending request for it: the dialog, or null; used up either way. */
export function takeTaskDialog(taskId: string): TaskDialog | null {
  if (once?.id !== taskId) return null
  const { dialog } = once
  once = null
  return dialog
}

/** Open `dialog` over the task view showing `id`. */
export function showTaskDialog(id: string, dialog: TaskDialog): void {
  for (const fn of listeners) fn(id, dialog)
}

/** Open a task with `dialog` open over it (statistics-time-entries D4, task-panel-timeline D4). */
export function openTaskDialog(id: string, dialog: TaskDialog): void {
  once = { id, dialog }
  // A view already showing that task takes it at once (it does not mount again).
  for (const fn of listeners) fn(id, dialog)
  arming = true
  try { openTaskPanel(id) } finally { arming = false }
}

/** Open a task with Time entries open (Statistics' time entries). */
export const openTaskTime = (id: string) => openTaskDialog(id, 'time')
