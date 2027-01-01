// Live reads for screens (OpenSpec change web-component-structure): the IndexedDB
// queries the task list, the calendar and the task panel run, as hooks and
// selectors here in the data layer, so components under src/app never query the
// database themselves. Each hook keeps the query, the default and the dependencies
// the screen used before, so what it re-renders on is unchanged.
import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getMeta } from './db'
import { cachedWindow, showEvents, type EventsWindow } from './calendarFeeds'
import { CALENDAR_COMPLETED_META_KEY, DEFAULT_GRID_PREFS, GRID_PREFS_META_KEY, normalizeGridPrefs, type GridPrefs } from './calendar'
import { hiddenIn, readCalendarsHidden } from './calendarVisibility'
import { useUserPrefsRow, useWorkspaceStateLoaded } from './localData'
import { compareByPosition } from './ordering'
import { loadCollapsedSections, loadListColumns, loadProjectCompleted, loadViewMode, type ProjectCompleted, type ProjectViewMode } from './sections'
import type { CalendarEvent, CalendarSubscription, ProjectPrefs, Reminder, Section, Task } from './types'
import { ALL_WORKSPACES } from './workspaces'

// Shared with the rest of the app (web-layering): one live query each, one visibility rule.
export { getTask, useAllLabels, useMembershipMap, useMemberships, useProjects as useLiveProjects } from './localData'

const NO_SECTIONS: Section[] = []
const NO_STRINGS: string[] = []
const NO_EVENTS: CalendarEvent[] = []
const NO_SUBSCRIPTIONS: CalendarSubscription[] = []
const NO_TASKS: Task[] = []

/** Every live section, for quick add's `#Project/Section` (#3784). */
export function useAllLiveSections(): Section[] {
  return useLiveQuery(() => db.sections.filter((x) => !x.deleted_at).toArray(), [], NO_SECTIONS)
}

/** Every section row of a project, deleted ones included (they still resolve a task's section). */
export function useProjectSectionRows(projectId: string | null): Section[] {
  return useLiveQuery(
    () => (projectId !== null ? db.sections.where('project_id').equals(projectId).toArray() : Promise.resolve(NO_SECTIONS)), [projectId], NO_SECTIONS,
  )
}

/** The live sections of a project, by position. */
export function useProjectLiveSections(projectId: string | null): Section[] {
  return useLiveQuery(
    () => (projectId ? db.sections.where('project_id').equals(projectId).filter((s) => !s.deleted_at).toArray().then((l) => l.sort(compareByPosition)) : Promise.resolve(NO_SECTIONS)),
    [projectId], NO_SECTIONS,
  )
}

/** The project's layout on this device (board-view); 'list' outside a project. */
export function useProjectViewMode(projectId: string | null): ProjectViewMode {
  return useLiveQuery(() => (projectId ? loadViewMode(projectId) : Promise.resolve('list' as const)), [projectId], 'list')
}

/** The project's layout once read, with the project it is for (undefined while reading): a caller can wait for it (native-lists-android D5). */
export function useProjectLayoutRead(projectId: string | null): { projectId: string; mode: ProjectViewMode } | null | undefined {
  return useLiveQuery(() => (projectId ? loadViewMode(projectId).then((mode) => ({ projectId, mode })) : null), [projectId])
}

/** Section keys folded on this device. */
export function useCollapsedSections(projectId: string | null): string[] {
  return useLiveQuery(() => (projectId !== null ? loadCollapsedSections(projectId) : Promise.resolve(NO_STRINGS)), [projectId], NO_STRINGS)
}

/** Whether the project's list shows custom fields as columns on this device. */
export function useListColumnsPref(projectId: string | null): boolean {
  return useLiveQuery(() => (projectId ? loadListColumns(projectId) : Promise.resolve(false)), [projectId], false)
}

/** This user's preferences row of a project (project_prefs): null while loading or when there is none. */
export function useProjectPrefsRow(projectId: string | null): ProjectPrefs | null {
  return useLiveQuery(async () => (projectId ? (await db.prefs.get(projectId)) ?? null : null), [projectId], null)
}

const NO_COMPLETED: ProjectCompleted = { list: false, board: false, inPlace: false }

/** How the project's page shows its completed tasks (completed-everywhere D1); undefined while it is read. */
export function useProjectCompleted(projectId: string | null): ProjectCompleted | undefined {
  return useLiveQuery(() => (projectId ? loadProjectCompleted(projectId) : Promise.resolve(NO_COMPLETED)), [projectId])
}

/**
 * Tasks of one project in any state, or of the Inbox (no project): the parent
 * picker applies its own rules. A project's come from the project_id index; Inbox
 * tasks are not indexed.
 */
export function useProjectTasks(projectId: string | null): Task[] {
  return useLiveQuery(
    () => (projectId ? db.tasks.where('project_id').equals(projectId).toArray() : db.tasks.filter((tk) => !tk.project_id).toArray()),
    [projectId], NO_TASKS,
  )
}

/** Number of live reminders of a task. */
export function useReminderCount(taskId: string): number {
  return useLiveQuery(() => db.reminders.where('task_id').equals(taskId).filter((r) => !r.deleted_at).count(), [taskId], 0)
}

const NO_REMINDERS: Reminder[] = []

/** A task's reminders that are not deleted (native-reminders D1: the task page's Reminder menu). */
export function useTaskReminders(taskId: string): Reminder[] {
  return useLiveQuery(() => db.reminders.where('task_id').equals(taskId).filter((r) => !r.deleted_at).toArray(), [taskId], NO_REMINDERS)
}

/** Cached events of subscribed calendars (calendar-feeds). */
export function useCalendarEvents(): CalendarEvent[] {
  return useLiveQuery(() => db.calendarEvents.toArray(), [], NO_EVENTS)
}

/** Calendar subscriptions of this account. */
export function useCalendarSubscriptions(): CalendarSubscription[] {
  return useLiveQuery(() => db.calendarSubscriptions.toArray(), [], NO_SUBSCRIPTIONS)
}

/**
 * The calendars hidden in the current workspace (calendars-per-workspace D1), or in All workspaces; `hidden` is
 * undefined until both the prefs row and the workspace have been read, so nothing is
 * shown or written on a guess.
 */
export function useHiddenCalendars(): { workspace: string; hidden: ReadonlySet<string> | undefined } {
  const row = useUserPrefsRow()
  const state = useWorkspaceStateLoaded()
  // All workspaces keeps its own entry under "*" (all-workspaces D6).
  const workspace = state && (state.all ? ALL_WORKSPACES : state.current)
  const loaded = row !== undefined && workspace !== undefined
  const stored = row?.calendars_hidden
  const hidden = useMemo(() => (loaded ? hiddenIn(readCalendarsHidden({ calendars_hidden: stored }), workspace) : undefined), [loaded, stored, workspace])
  return { workspace: workspace ?? '', hidden }
}

export interface VisibleCalendarEvents {
  subs: CalendarSubscription[]
  subMap: Map<string, CalendarSubscription>
  /** Cached events of enabled calendars not hidden in the current workspace; none until that is known. */
  events: CalendarEvent[]
}

/**
 * The one filter of every view that draws events (calendars-per-workspace D2). Free time
 * and the assistant read the database themselves, so hidden calendars stay busy there.
 */
export function useVisibleCalendarEvents(): VisibleCalendarEvents {
  const all = useCalendarEvents()
  const subs = useCalendarSubscriptions()
  const { hidden } = useHiddenCalendars()
  return useMemo(() => {
    const subMap = new Map(subs.map((s) => [s.id, s]))
    const events = hidden ? all.filter((e) => subMap.get(e.subscriptionId)?.enabled !== false && !hidden.has(e.subscriptionId)) : NO_EVENTS
    return { subs, subMap, events }
  }, [all, subs, hidden])
}

/** Whether this device shows subscribed calendars in the grid (on unless turned off). */
export function useShowEvents(): boolean {
  return useLiveQuery(showEvents, [], true)
}

/** Completed calendar tasks are hidden unless explicitly enabled on this device. */
export function useCalendarShowCompleted(): boolean {
  return useLiveQuery(async () => (await getMeta<unknown>(CALENDAR_COMPLETED_META_KEY, false)) === true, [], false)
}

/** The range of days the device cache of subscribed calendars covers, and when it was fetched. */
export function useCachedEventsWindow(): EventsWindow | null {
  return useLiveQuery(cachedWindow, [], null)
}

/** The calendar grid preferences of this device (Dexie meta, never synced). */
export function useGridPrefs(): GridPrefs {
  return useLiveQuery(() => getMeta<unknown>(GRID_PREFS_META_KEY, null).then(normalizeGridPrefs), [], DEFAULT_GRID_PREFS)
}

/** The grid preferences read once, for code that runs before the live query delivers. */
export async function readGridPrefs(): Promise<GridPrefs> {
  return normalizeGridPrefs(await getMeta<unknown>(GRID_PREFS_META_KEY, null))
}

