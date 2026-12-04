// The tab a task opens on (task-detail-redesign D5): remembered on this device, or asked
// for once by a caller that opens a task for one tab, such as a Statistics time entry
// opening its task's Time tab (OpenSpec change statistics-time-entries, design D4).
// Small and free of components, so a screen can import it without the task panel.
import { readEnum, writeString } from '../../lib/deviceStorage'
import { openTaskPanel } from '../panel'
import { resettable } from '../../lib/moduleState'
import { onTaskOpening } from '../taskOpenHooks'

export const TASK_TAB_KEY = 'ot.taskTab'
export type TaskTab = 'comments' | 'activity' | 'history' | 'time'
export const TASK_TABS: readonly TaskTab[] = ['comments', 'activity', 'history', 'time']

export function readTaskTab(): TaskTab {
  return readEnum(TASK_TAB_KEY, TASK_TABS, 'comments')
}

export function writeTaskTab(tab: TaskTab): void {
  writeString(TASK_TAB_KEY, tab) // device-local convenience only
}

const listeners = new Set<(id: string, tab: TaskTab) => void>()
/** The tab one task opens on, once, without touching the remembered one. */
let once: { id: string; tab: TaskTab } | null = null
/** True while `openTaskOnTab` itself opens the task, so its own open does not expire `once`. */
let arming = false
resettable('taskTabOnce', () => { once = null; arming = false })
// Any other open of a task expires a request no tab area took (a page that never mounted).
onTaskOpening(() => { if (!arming) once = null })

/** A mounted tab area hears a one-off request; it acts only when `id` is the task it shows or is about to show. */
export function onTaskTabRequest(fn: (id: string, tab: TaskTab) => void): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

/** The tab a tab area for `taskId` opens on: a one-off request for that task, else the remembered one. Pure. */
export function initialTaskTab(taskId: string): TaskTab {
  return once?.id === taskId ? once.tab : readTaskTab()
}

/** The area showing `taskId` takes a one-off request for it: the tab, or null; used up either way. */
export function takeTaskTab(taskId: string): TaskTab | null {
  if (once?.id !== taskId) return null
  const { tab } = once
  once = null
  return tab
}

/**
 * Open a task on `tab` for this open only (statistics-time-entries D4): the remembered tab
 * stays the user's own, so the next task opened anywhere else shows the tab they last chose.
 */
export function openTaskOnTab(id: string, tab: TaskTab): void {
  once = { id, tab }
  // An area already showing that task takes it at once (it does not mount again).
  for (const fn of listeners) fn(id, tab)
  arming = true
  try { openTaskPanel(id) } finally { arming = false }
}
