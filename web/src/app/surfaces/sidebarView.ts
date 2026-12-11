// The `sidebar` view (native-tablet-android D2): what the web sidebar lists, as data for the
// native tablet frame. Worked out from the same inputs the Sidebar component reads, so the two
// cannot drift; `useSidebarView` gathers them. Pure, so it is tested without React.
import type { ShellSidebarEntry, ShellSidebarGroup, ShellSidebarView } from '../../generated/bridge'
import type { Favourite } from '../../lib/favourites'
import { t } from '../../lib/i18n'
import type { ProjectNode, ProjectTree } from '../../lib/projects'
import type { Label, View } from '../../lib/types'
import { BUILTIN_VIEW_ICON, builtinViewName } from '../builtinViews'
import { routePath, type Route } from '../router'
import { openTasksLabel } from '../useSidebarCounts'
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
  const menu = [
    entry('projects', routePath({ view: 'projects' } as Route), t('All projects'), { icon: 'folder' }),
    entry('labels', routePath({ view: 'labels' } as Route), t('All labels'), { icon: 'tag' }),
    entry('settings', routePath({ view: 'settings' } as Route), t('Settings'), { icon: 'settings' }),
  ]
  if (i.locked) return { destinations, groups: [], menu, locked: true }
  const groups: ShellSidebarGroup[] = []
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
  const all = [...destinations, ...groups.flatMap((g) => g.entries)]
  const selected = all.find((e) => e.route === i.route)?.route
  return { destinations, groups, menu, ...(selected ? { selected } : {}) }
}
