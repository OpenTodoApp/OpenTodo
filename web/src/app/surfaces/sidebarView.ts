// The `sidebar` view (native-tablet-android D2): what the web sidebar lists, as data for the
// native tablet frame. Worked out from the same inputs the Sidebar component reads, so the two
// cannot drift; `useSidebarView` gathers them. Pure, so it is tested without React.
import type { ShellSidebarEntry, ShellSidebarGroup, ShellSidebarStatus, ShellSidebarView } from '../../generated/bridge'
import type { Favourite } from '../../lib/favourites'
import { t } from '../../lib/i18n'
import type { ProjectNode, ProjectTree } from '../../lib/projects'
import type { Label, View, Workspace } from '../../lib/types'
import { ALL_WORKSPACES, workspaceLabel } from '../../lib/workspaces'
import { BUILTIN_VIEW_ICON, builtinViewName } from '../builtinViews'
import { CALENDAR_VIEWS } from '../combinedViews'
import { parseRoute, routePath, type Route } from '../router'
import { openTasksLabel } from '../useSidebarCounts'
import { workspaceSwitchPath } from '../workspaceNav'
import { hueHex } from './listParts'

/** A destination as `useDestinations` gives it. */
export interface SidebarDestination { id: string; route: Route; label: string; icon: string; count?: number }

export interface SidebarInput {
  /** The primary destinations in the person's order, then More's. */
  primary: readonly SidebarDestination[]
  more: readonly SidebarDestination[]
  favourites: readonly Favourite[]
  tree: ProjectTree
  /** This device's folded parents. */
  collapsed: ReadonlySet<string>
  /** Each project's count as the sidebar shows it (rolled up under a folded parent). */
  projectCounts: ReadonlyMap<string, number>
  labels: readonly Label[]
  labelCounts: ReadonlyMap<string, number>
  views: readonly View[]
  viewCounts: ReadonlyMap<string, { ok: boolean; count?: number }>
  /** Which groups are open on this device. */
  open: { more: boolean; projects: boolean; labels: boolean; filters: boolean }
  /** The route the page shows. */
  route: string
  /** An encrypted account that is locked: destinations and counts only (umbrella D6). */
  locked: boolean
  /** The account's workspaces and the one the device is in (`all`: All workspaces), for the switcher (#3537). */
  workspaces?: { list: readonly Pick<Workspace, 'id' | 'name' | 'color' | 'default'>[]; current: string; all: boolean }
  /** The sync line while the sync needs attention (`syncLine`), as the web sidebar shows it above its footer. */
  sync?: { severity: 'warning' | 'error'; text: string; name: string } | null
}

/** The sync line for the native sidebar (native-sidebar-sync), within the contract's lengths. */
function syncStatus(sync: SidebarInput['sync']): { status?: ShellSidebarStatus } {
  if (!sync || !sync.text) return {}
  return { status: { severity: sync.severity, text: sync.text.slice(0, 200), a11y: (sync.name || sync.text).slice(0, 1000) } }
}

/**
 * The web sidebar header's switcher as a group (#3537): titled with the current workspace, it lists
 * All workspaces (with two or more) and the other workspaces, each opening `workspaceSwitchPath`, then
 * Manage workspaces, where a new one is made: shown with one workspace too, as the header's menu (#4125).
 */
function workspaceGroup(w: NonNullable<SidebarInput['workspaces']>): ShellSidebarGroup | null {
  if (!w.list.length) return null
  const current = w.all ? undefined : w.list.find((x) => x.id === w.current)
  const name = w.all ? t('All workspaces') : current ? workspaceLabel(current.name, current.default) : t('Personal')
  const entries: ShellSidebarEntry[] = []
  if (!w.all && w.list.length > 1) entries.push(entry(`ws:${ALL_WORKSPACES}`, workspaceSwitchPath(ALL_WORKSPACES), t('All workspaces'), { icon: 'layers' }))
  for (const x of w.list) {
    if (!w.all && x.id === w.current) continue
    entries.push(entry(`ws:${x.id}`, workspaceSwitchPath(x.id), workspaceLabel(x.name, x.default), x.color ? { hue: hueHex(x.color) } : { icon: 'circle' }))
  }
  entries.push(entry('ws:manage', routePath({ view: 'settings', section: 'workspaces' } as Route), t('Manage workspaces'), { icon: 'settings' }))
  return { id: 'workspaces', title: t('Workspace: {name}', { name }), entries }
}

const MAX_ENTRIES = 2000

function a11y(title: string, count?: number): string {
  const words = openTasksLabel(count)
  return words ? `${title}, ${words}` : title
}

function entry(id: string, route: string, title: string, o: { icon?: string; hue?: string; count?: number; depth?: number; folded?: boolean } = {}): ShellSidebarEntry {
  const e: ShellSidebarEntry = { id, route, title, a11y: a11y(title, o.count) }
  if (o.icon) e.icon = o.icon
  if (o.hue) e.hue = o.hue
  if (o.count) e.count = o.count
  if (o.depth) e.depth = o.depth
  if (o.folded !== undefined) e.folded = o.folded
  return e
}

const destination = (d: SidebarDestination): ShellSidebarEntry => entry(d.id, routePath(d.route), d.label, { icon: d.icon, count: d.count })

/** The project tree in the sidebar's order, a folded parent's children left out. */
function projectEntries(tree: ProjectTree, collapsed: ReadonlySet<string>, counts: ReadonlyMap<string, number>): ShellSidebarEntry[] {
  const out: ShellSidebarEntry[] = []
  const walk = (n: ProjectNode) => {
    if (out.length >= MAX_ENTRIES) return
    const parent = n.children.length > 0
    const folded = parent && collapsed.has(n.id)
    out.push(entry(`project:${n.id}`, routePath({ view: 'project', id: n.id } as Route), n.item.name,
      { icon: 'hash', hue: n.item.color ? hueHex(n.item.color) : undefined, count: counts.get(n.id), depth: n.depth, folded: parent ? folded : undefined }))
    if (!folded) for (const c of n.children) walk(c)
  }
  for (const r of tree.roots) walk(r)
  return out
}

function favouriteEntry(f: Favourite, i: SidebarInput): ShellSidebarEntry | null {
  switch (f.kind) {
    case 'project': return entry(`fav:project:${f.id}`, routePath({ view: 'project', id: f.id } as Route), f.item.name,
      { icon: 'hash', hue: f.item.color ? hueHex(f.item.color) : undefined, count: i.projectCounts.get(f.id) })
    case 'label': return entry(`fav:label:${f.id}`, routePath({ view: 'label', id: f.id } as Route), f.item.name,
      { icon: 'tag', hue: f.item.color ? hueHex(f.item.color) : undefined, count: i.labelCounts.get(f.id) })
    case 'view': {
      const c = i.viewCounts.get(f.id)
      return entry(`fav:view:${f.id}`, routePath({ view: 'view', id: f.id } as Route), f.item.name,
        { icon: 'filter', hue: f.item.color ? hueHex(f.item.color) : undefined, count: c?.ok ? c.count : undefined })
    }
    case 'list': return entry(`fav:list:${f.id}`, routePath({ view: f.id } as Route), builtinViewName(f.id), { icon: BUILTIN_VIEW_ICON[f.id] })
    default: return null // pinned notes are the Notes space's
  }
}

export function sidebarView(i: SidebarInput): ShellSidebarView {
  const destinations = i.primary.map(destination)
  const combined = i.workspaces?.all
  const menu = [
    entry('projects', routePath({ view: 'projects' } as Route), t('All projects'), { icon: 'folder' }),
    entry('labels', routePath({ view: 'labels' } as Route), t('All labels'), { icon: 'tag' }),
    entry('settings', routePath({ view: 'settings' } as Route), t('Settings'), { icon: 'settings' }),
  ].filter((e) => !combined || e.id === 'settings')
  if (i.locked) return { destinations, groups: [], menu, locked: true, ...syncStatus(i.sync) }
  const groups: ShellSidebarGroup[] = []
  const ws = i.workspaces && workspaceGroup(i.workspaces)
  if (ws) groups.push(ws)
  const active = destinations.find((e) => e.route === i.route || (e.id === 'calendar' && CALENDAR_VIEWS.has(parseRoute(i.route).view)))?.route
  if (combined) return { destinations, groups, menu, ...(active ? { selected: active } : {}), ...syncStatus(i.sync) }
  if (i.more.length) groups.push({ id: 'more', title: t('More'), folded: !i.open.more, entries: i.more.map(destination) })
  const favs = i.favourites.map((f) => favouriteEntry(f, i)).filter((e): e is ShellSidebarEntry => e !== null)
  if (favs.length) groups.push({ id: 'favourites', title: t('Favourites'), entries: favs })
  groups.push({ id: 'projects', title: t('Projects'), folded: !i.open.projects, entries: projectEntries(i.tree, i.collapsed, i.projectCounts) })
  if (i.labels.length) groups.push({ id: 'labels', title: t('Labels'), folded: !i.open.labels,
    entries: i.labels.slice(0, MAX_ENTRIES).map((l) => entry(`label:${l.id}`, routePath({ view: 'label', id: l.id } as Route), l.name,
      { icon: 'tag', hue: l.color ? hueHex(l.color) : undefined, count: i.labelCounts.get(l.id) })) })
  if (i.views.length) groups.push({ id: 'filters', title: t('Views'), folded: !i.open.filters,
    entries: i.views.slice(0, MAX_ENTRIES).map((v) => { const c = i.viewCounts.get(v.id); return entry(`view:${v.id}`, routePath({ view: 'view', id: v.id } as Route), v.name,
      { icon: 'filter', hue: v.color ? hueHex(v.color) : undefined, count: c?.ok ? c.count : undefined }) }) })
  const selected = active ?? groups.flatMap((g) => g.entries).find((e) => e.route === i.route)?.route
  return { destinations, groups, menu, ...(selected ? { selected } : {}), ...syncStatus(i.sync) }
}
