// Gathers the `sidebar` view's inputs (native-tablet-android D2) from the hooks the web Sidebar
// reads, for the Tasks space. Mounted by SidebarViewHost while a native sidebar subscribes.
import { useMemo } from 'react'
import type { ShellSidebarView } from '../../generated/bridge'
import { useEncryption } from '../../lib/e2ee'
import { useFeatures } from '../../lib/features'
import { useMembershipMap, useProjects, useUserPrefsRow, useWorkspaceState } from '../../lib/localData'
import { buildProjectTree, useCollapsedProjects, visibleProjects } from '../../lib/projects'
import { useCurrentUserId } from '../../lib/sharing'
import { useUnreadCounts } from '../../lib/feed'
import { useLabelData } from '../LabelsView'
import { routePath, useRoute } from '../router'
import { useDestinations } from '../sidebarDestinations'
import { useFavourites } from '../useFavourites'
import { useSidebarCounts } from '../useSidebarCounts'
import { useSidebarGroups } from '../useSidebarGroups'
import { useViews } from '../useViews'
import { useSyncLine } from '../SyncStatus'
import { sidebarView } from './sidebarView'

const NO_SET: ReadonlySet<string> = new Set()

export function useSidebarView(): { view: ShellSidebarView | null; setGroupOpen: ReturnType<typeof useSidebarGroups>['setGroupOpen']; setMoreOpen: (open: boolean) => void } {
  const route = useRoute()
  const enc = useEncryption()
  const locked = enc.enabled && !enc.unlocked
  const userId = useCurrentUserId() ?? ''
  const on = useFeatures()
  const prefsRow = useUserPrefsRow()
  const allProjects = useProjects()
  const projects = useMemo(() => visibleProjects(allProjects), [allProjects])
  const collapsedLive = useCollapsedProjects(projects)
  const collapsed = collapsedLive?.set ?? NO_SET
  const tree = useMemo(() => buildProjectTree(projects), [projects])
  const memberMap = useMembershipMap()
  const unread = useUnreadCounts()
  const { labels, counts: labelCounts } = useLabelData()
  const views = useViews()
  const favourites = useFavourites()
  const { moreOpen, setMoreOpen, groupOpen, setGroupOpen } = useSidebarGroups()
  const { list: wsList, current: wsCurrent, all: wsAll } = useWorkspaceState()
  const workspaces = useMemo(() => ({ list: wsList, current: wsCurrent, all: !!wsAll }), [wsList, wsCurrent, wsAll])
  const { counts, viewCounts, today } = useSidebarCounts({ userId, tree, collapsed, views, labels, allProjects })
  // `drawer: false`: beside a native sidebar there is no tab bar, so Inbox, Today and Upcoming stay in it.
  const { primary, rest } = useDestinations({ route, collapsed: false, drawer: false, hints: false, prefsRow, today, counts, shared: memberMap.size > 0, unreadTotal: unread.total, on, all: wsAll })
  const line = useSyncLine()
  // Kept while its words are the same, so the view is sent again only when they change.
  const sync = useMemo(() => line && { severity: line.severity, text: line.text, name: line.name }, [line?.severity, line?.text, line?.name]) // eslint-disable-line react-hooks/exhaustive-deps
  const ready = collapsedLive !== undefined && prefsRow !== undefined
  const view = useMemo(() => !ready ? null : sidebarView({
    primary: primary.map((d) => ({ id: d.id, route: d.route, label: d.label, icon: d.icon, count: d.count })),
    more: rest.map((m) => ({ id: m.id, route: m.route, label: m.label, icon: m.icon })),
    favourites: favourites.filter((f) => f.kind !== 'note'),
    tree, collapsed, projectCounts: counts.byProject, labels, labelCounts, views, viewCounts,
    open: { more: moreOpen, projects: groupOpen.projects, labels: groupOpen.labels, filters: groupOpen.filters },
    route: routePath(route), locked, workspaces, sync,
  }), [ready, primary, rest, favourites, tree, collapsed, counts.byProject, labels, labelCounts, views, viewCounts, moreOpen, groupOpen, route, locked, workspaces, sync])
  return { view, setGroupOpen, setMoreOpen }
}
