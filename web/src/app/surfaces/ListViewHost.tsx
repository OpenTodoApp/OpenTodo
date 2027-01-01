// The `list` view's provider for one route (native-lists-android D1): mounted by the channel
// host while a surface subscribes to the route, it works out the view from the live list
// model and hands every new one to the subscribers. Its own chunk, as TodayViewHost.
// `/projects` in a shell that lists `projects-native` is the Projects tab (native-projects D1).
import { useEffect, useMemo } from 'react'
import type { ShellListView } from '../../generated/bridge'
import { readCalendarMode } from '../../lib/calendarMode'
import { useEncryption } from '../../lib/e2ee'
import { isFavourite } from '../../lib/favourites'
import { useFeature } from '../../lib/features'
import { useHabitsEnabled } from '../../lib/habitPrefs'
import { t } from '../../lib/i18n'
import { useAllTaskRows, useProjects, useProjectsLoaded, useUserPrefsRow } from '../../lib/localData'
import { summarizeProjects } from '../../lib/projectHealth'
import { useMinuteNow } from '../../lib/timeEntries'
import type { Route } from '../router'
import { useToday, useViewerZone } from '../useViews'
import { useListView, type LiveList } from './useListView'
import { nativeProjectsRoute } from './projectsRoute'
import { projectsView } from './projectsView'

export interface ListFeed {
  emits: Set<(view: ShellListView) => void>
  /** The last view sent, for a new subscriber. */
  last: ShellListView | null
  /** The list's fold, for the `fold` intent (design D3); false while the list is not mounted. */
  fold: (section: string, open: boolean) => boolean
  /** A drag's drop in the list (native-list-reorder); null while the list is not mounted. */
  reorder: LiveList['reorder']
  /** A row's Move up or Move down (native-row-menu). */
  step: LiveList['step']
  /** Ticked rows dragged together (native-list-select). */
  gather: LiveList['gather']
}

export default function ListViewHost({ route, feed }: { route: string; feed: ListFeed }) {
  return nativeProjectsRoute(route) ? <ProjectsHost feed={feed} /> : <TaskListHost route={route} feed={feed} />
}

function TaskListHost({ route, feed }: { route: string; feed: ListFeed }): null {
  const { view, fold, reorder, step, gather } = useListView(route)
  useEffect(() => { feed.fold = fold; feed.reorder = reorder; feed.step = step; feed.gather = gather }, [feed, fold, reorder, step, gather])
  useEffect(() => {
    if (!view) return
    feed.last = view
    for (const emit of feed.emits) emit(view)
  }, [feed, view])
  return null
}

/** The Projects tab's cards, from the same rows and sums as the phone's web page (PhoneProjects). */
function ProjectsHost({ feed }: { feed: ListFeed }): null {
  const all = useProjects()
  const loaded = useProjectsLoaded() !== undefined
  const tasks = useAllTaskRows()
  const today = useToday()
  const zone = useViewerZone()
  const now = useMinuteNow(true)
  const prefs = useUserPrefsRow()
  const enc = useEncryption()
  const locked = enc.enabled && !enc.unlocked
  const notes = useFeature('notes')
  const habits = useHabitsEnabled()
  const calendar = useFeature('calendar')
  const summaries = useMemo(() => summarizeProjects({ projects: all, tasks, today, now, zone, rollUp: () => true }), [all, tasks, today, now, zone])
  const view = useMemo((): ShellListView | null => {
    if (!loaded && !locked) return null
    const places: { id: string; label: string; icon: string; route: Route; on: boolean }[] = [
      { id: 'notes', label: t('Notes'), icon: 'notebook-pen', route: { view: 'notes' }, on: notes },
      { id: 'habits', label: t('Habits'), icon: 'leaf', route: { view: 'habits' }, on: habits },
      { id: 'calendar', label: t('Calendar'), icon: 'calendar-days', route: { view: readCalendarMode() } as Route, on: calendar },
    ]
    return projectsView({ projects: all, tasks, summaries, locked, favourite: (id) => isFavourite(prefs, 'project', id), places: places.filter((p) => p.on) })
  }, [loaded, locked, all, tasks, summaries, prefs, notes, habits, calendar])
  useEffect(() => {
    feed.fold = () => false
    feed.reorder = async () => null
    feed.step = async () => null
    feed.gather = async () => null
  }, [feed])
  useEffect(() => {
    if (!view) return
    feed.last = view
    for (const emit of feed.emits) emit(view)
  }, [feed, view])
  return null
}
