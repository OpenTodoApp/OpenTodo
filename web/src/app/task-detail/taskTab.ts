// The tab a task opens on (task-detail-redesign D5): remembered on this device, and
// chosen by a caller that opens a task for one tab, such as a Statistics time entry
// opening its task's Time tab (OpenSpec change statistics-time-entries, design D4).
// Small and free of components, so a screen can import it without the task panel.
import { readEnum, writeString } from '../../lib/deviceStorage'
import { openTaskPanel } from '../panel'

export const TASK_TAB_KEY = 'ot.taskTab'
export type TaskTab = 'comments' | 'activity' | 'history' | 'time'
export const TASK_TABS: readonly TaskTab[] = ['comments', 'activity', 'history', 'time']

export function readTaskTab(): TaskTab {
  return readEnum(TASK_TAB_KEY, TASK_TABS, 'comments')
}

export function writeTaskTab(tab: TaskTab): void {
  writeString(TASK_TAB_KEY, tab) // device-local convenience only
}

const listeners = new Set<(tab: TaskTab) => void>()

/** A mounted tab area follows a tab asked for while it shows (a docked task that stays open). */
export function onTaskTabRequest(fn: (tab: TaskTab) => void): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

/** Open a task on `tab`: remembered as if the tab had been clicked, then opened the one way a task opens. */
export function openTaskOnTab(id: string, tab: TaskTab): void {
  writeTaskTab(tab)
  for (const fn of listeners) fn(tab)
  openTaskPanel(id)
}
