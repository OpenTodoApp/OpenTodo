// What each place of the phone tab bar is (OpenSpec change tab-bar-places): its name,
// its icon (design D5), where it goes and when it is current (D4). The web tab bar, the
// touch tablet's rail, the drawer and the native frame read the bar through here.
import { useMemo } from 'react'
import type { IconName } from '../ui'
import { orderDestinations } from '../lib/appearance'
import { useFeatures } from '../lib/features'
import { t } from '../lib/i18n'
import { useProjects, useUserPrefsRow, useWorkspaceState } from '../lib/localData'
import { usePeopleEnabled } from '../lib/peoplePrefs'
import { visibleProjects } from '../lib/projects'
import { readCalendarMode } from '../lib/calendarMode'
import { placeAvailable, tabBarPlaces, type PlaceContext, type TabPlace } from '../lib/tabBar'
import { CALENDAR_VIEWS, COMBINED_PLACES } from './combinedViews'
import { useViews } from './useViews'
import { projectsTabRoute, type Route } from './router'

/** A place as the bar draws it. */
export interface BarPlace {
  id: TabPlace
  label: string
  icon: IconName
}

const BUILTIN: Record<string, { label: () => string; icon: IconName }> = {
  // Inbox and Upcoming take the `tab` context (GitHub issue #2267): the short word a language's phone apps use.
  inbox: { label: () => t('Inbox', { context: 'tab' }), icon: 'inbox' },
  today: { label: () => t('Today'), icon: 'sun' },
  upcoming: { label: () => t('Upcoming', { context: 'tab' }), icon: 'calendar-days' },
  anytime: { label: () => t('Anytime'), icon: 'coffee' },
  calendar: { label: () => t('Calendar'), icon: 'calendar-range' },
  projects: { label: () => t('Projects'), icon: 'folder' },
  notes: { label: () => t('Notes'), icon: 'notebook-pen' },
  habits: { label: () => t('Habits'), icon: 'leaf' },
  people: { label: () => t('People'), icon: 'users' },
  nearby: { label: () => t('Nearby', { context: 'tasks' }), icon: 'locate-fixed' },
  // Search (GitHub issue #3763): not a screen, the tap opens the search palette.
  search: { label: () => t('Search'), icon: 'search' },
}

/** What the places can be now: features, saved views and the projects the sidebar shows. */
export function usePlaceContext(): PlaceContext & { viewNames: ReadonlyMap<string, string>; projectNames: ReadonlyMap<string, string> } {
  const on = useFeatures()
  const people = usePeopleEnabled()
  const views = useViews()
  const projects = useProjects()
  return useMemo(() => {
    const shown = visibleProjects(projects)
    return {
      on,
      people,
      views: new Set(views.map((v) => v.id)),
      projects: new Set(shown.map((p) => p.id)),
      viewNames: new Map(views.map((v) => [v.id, v.name])),
      projectNames: new Map(shown.map((p) => [p.id, p.name])),
    }
  }, [on, people, views, projects])
}

/** The name of a saved view or a project when its own name must stay on the device. */
export function genericPlaceName(id: string): string {
  return id.startsWith('view:') ? t('Saved view') : t('Project')
}

/** A place's name and icon; a view or project that is gone keeps a generic name. */
export function describePlace(id: TabPlace, names: { viewNames: ReadonlyMap<string, string>; projectNames: ReadonlyMap<string, string> }): BarPlace {
  if (id.startsWith('view:')) return { id, label: names.viewNames.get(id.slice(5)) || genericPlaceName(id), icon: 'rows-3' }
  if (id.startsWith('project:')) return { id, label: names.projectNames.get(id.slice(8)) || genericPlaceName(id), icon: 'hash' }
  const b = BUILTIN[id]!
  return { id, label: b.label(), icon: b.icon }
}

/** The combined sidebar's places in All workspaces, otherwise the person's four places. */
export function useTabBarPlaces(): BarPlace[] {
  const row = useUserPrefsRow()
  const ctx = usePlaceContext()
  const all = useWorkspaceState().all
  return useMemo(() => {
    const ids = all
      ? orderDestinations(COMBINED_PLACES, row?.sidebar_order).filter((id) => placeAvailable(id, ctx))
      : tabBarPlaces(row, ctx)
    return ids.map((id) => describePlace(id, ctx))
  }, [row, ctx, all])
}

/** Where a place goes: Calendar in its last mode, Projects to the project last shown (app-shell "Phone navigation"). */
export function placeRoute(id: string, projects: ReturnType<typeof useProjects>): Route | null {
  if (id.startsWith('view:')) return { view: 'view', id: id.slice(5) }
  if (id.startsWith('project:')) return { view: 'project', id: id.slice(8) }
  switch (id) {
    case 'inbox': case 'today': case 'upcoming': case 'anytime': case 'notes': case 'habits': case 'people': case 'nearby': return { view: id } as Route
    case 'calendar': return { view: readCalendarMode() } as Route
    case 'projects': {
      const last = projectsTabRoute()
      return last.view === 'project' && !projects.some((p) => p.id === last.id && !p.archived) ? { view: 'projects' } : last
    }
    default: return null
  }
}

/**
 * The place of `places` whose screen `route` shows (D4): a list on its own screen,
 * Calendar in any mode, a saved view or a project on its page, and Projects on the
 * Projects page and on a project the bar does not hold itself.
 */
export function currentPlace(places: readonly { id: string }[], route: Route): string | null {
  const ids = places.map((p) => p.id)
  const has = (id: string) => ids.includes(id) ? id : null
  switch (route.view) {
    case 'inbox': case 'today': case 'upcoming': case 'anytime': case 'notes': case 'habits': case 'people': case 'nearby': return has(route.view)
    case 'view': return has(`view:${route.id}`)
    case 'project': return has(`project:${route.id}`) ?? has('projects')
    case 'projects': return has('projects')
    default: return CALENDAR_VIEWS.has(route.view) ? has('calendar') : null
  }
}
