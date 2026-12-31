import { Fragment, Suspense, useMemo, useRef, useState } from 'react'
import { hueFor, Icon, ReadAs, SidebarGroup, SidebarGroupAction, SidebarHeader, SidebarItem, useMediaQuery, useScrollEdges } from '../ui'
// ProjectHeader imports through this re-export to preserve the entry chunk split (see the bundle budget).
export { ProjectMark } from './ProjectMark'
import { keysOf } from '../lib/shortcuts'
import { useShortcutHints } from '../lib/shortcutHints'
import { lazy } from '../lib/lazy'
import { readSidebarCounts, readSidebarScheduleShown } from '../lib/appearance'
import { useMembershipMap, useProjects, useSidebarRowsLoaded, useUserPrefsRow } from '../lib/localData'
import { logicalToday } from '../lib/dates'
import { SidebarFooter } from './SidebarFooter'
import { useCurrentWorkspace, WorkspaceControl, WorkspaceMark } from './WorkspaceControl'
import { buildProjectTree, useCollapsedProjects, visibleProjects } from '../lib/projects'
import type { User } from '../lib/types'
import { isDashboard } from '../lib/views'
import { LabelRow, NewLabelForm, useLabelData, useLabelDrag } from './LabelsView'
import { ViewMark, ViewMenu } from './ViewsView'
import { FavouritesGroup } from './FavouritesGroup'
import { useFavourites } from './useFavourites'
import { useViews } from './useViews'
import { navigateFromSidebar, type Route } from './router'
import { contextForRowMenu, holdForRowMenu } from './rowMenuHold'
import { useUnreadCounts } from '../lib/feed'
import { t } from '../lib/i18n'
import { StartGuideMoreItem, StartGuideMoreMenuItems } from './FirstDay'
import { SidebarSchedule } from './calendar/SidebarSchedule'
import { useShownSpace } from '../lib/sidebarSpace'
import { shell } from '../lib/shell'
import { SpaceSwitch } from './SpaceSwitch'
import { useFeatures } from '../lib/features'
import { MoreMenu, useDestinations } from './sidebarDestinations'
import { ProjectsGroup, useProjectEdits, useRevealProject } from './SidebarProjects'
import { openTasksLabel, useSidebarCounts } from './useSidebarCounts'
import { useSidebarFind } from './useSidebarFind'
import { type GroupId, useSidebarGroups } from './useSidebarGroups'

// The Resurface row's dot (notes-resurface D2): its own chunk, loaded with the Notes space.
const ResurfaceDot = lazy(() => import('./notes/ResurfaceDot').then((m) => ({ default: m.ResurfaceDot })))

/** The Notes space's groups (notes-space D1), loaded when the space is first shown. */
const NotesSidebar = lazy(() => import('./notes/NotesSidebar').then((m) => ({ default: m.NotesSidebar })))
/** The Habits space's groups (habits-space D5), loaded when the space is first shown. */
const HabitsSidebar = lazy(() => import('./habits/HabitsSidebar').then((m) => ({ default: m.HabitsSidebar })))
const GoalsSidebar = lazy(() => import('./goals/GoalsSidebar').then((m) => ({ default: m.GoalsSidebar })))
const PeopleSidebar = lazy(() => import('./people/PeopleSidebar'))
/** Back and Forward (installed-app-history D1): their own chunk, loaded in the installed app only. */
const HistoryButtons = lazy(() => import('./HistoryButtons').then((m) => ({ default: m.HistoryButtons })))
/** Keeps the two buttons' room while their chunk loads, so the header row does not shift. */
const HISTORY_SLOT = <><span aria-hidden="true" className="ui-btn ui-btn--icon ui-btn--ghost ui-btn--sm invisible" /><span aria-hidden="true" className="ui-btn ui-btn--icon ui-btn--ghost ui-btn--sm invisible" /></>

/**
 * From 768 px with a fine pointer, More is a menu row after the primary destinations
 * instead of a group above Favourites (sidebar-compact-desktop): the projects keep their
 * room. Touch keeps the inline group; both scroll with the rest (sidebar-small-screens).
 */
export const MORE_MENU_QUERY = '(min-width: 48rem) and (pointer: fine)'

export function Sidebar({ route, user, onSearch, onAddTask, onShortcuts, onFeedback, onAssistant, onSignOut, collapsed = false }: {
  route: Route
  user: User
  /** Add task (add-task-button D1): what `q` does here. */
  onAddTask?: () => void
  /** Opens the search and command palette (the footer's Search item). */
  onSearch?: () => void
  /** Opens the keyboard cheat sheet (`?`). */
  onShortcuts?: () => void
  onFeedback?: () => void
  /** Opens the assistant panel (Shift+I); absent when the assistant is not available. */
  onAssistant?: () => void
  /** Signs out of this device (the account menu, after its confirmation). */
  onSignOut?: () => void
  /** The icon rail (app-shell "Resizable sidebar"); the shell's edge toggle switches it. */
  collapsed?: boolean
}) {
  const workspace = useCurrentWorkspace()
  // What the current workspace switched off leaves the sidebar (workspace-feature-switches D4).
  const on = useFeatures()
  // The space follows the screen where it belongs to one, else stays as chosen (notes-space D3); a space that is off, or All workspaces, is Tasks (habits-space D3).
  const space = useShownSpace(route.view)
  // All workspaces shows its three destinations and nothing else (all-workspaces D8).
  const all = workspace.all
  const hints = useShortcutHints()
  const moreAsMenu = useMediaQuery(MORE_MENU_QUERY)
  // Below 768 px the sidebar is the phone drawer, under a tab bar with Today, Inbox and Upcoming (phone-v2 D7).
  const drawer = !useMediaQuery('(min-width: 48rem)')
  // The installed app's own window has no browser bar (installed-app-history D2); a native shell draws its own Back.
  const installed = (useMediaQuery('(display-mode: standalone)') || (navigator as Navigator & { standalone?: boolean }).standalone === true) && shell() === null
  const projectCountMode = useMediaQuery('(pointer: coarse)') ? 'always' : 'hover'
  const scroller = useRef<HTMLDivElement>(null)
  useScrollEdges(scroller)
  const prefsRow = useUserPrefsRow()
  // Every count on (sidebar-polish D1, D2): counts at rest, the row's menu in their place on hover.
  const countsAll = readSidebarCounts(prefsRow) === 'all'
  const { moreOpen, setMoreOpen, groupOpen, setGroupOpen, toggleGroup } = useSidebarGroups()
  // Live projects (archived included) for saved views; the tree shows the visible ones.
  const allProjects = useProjects()
  const projects = useMemo(() => visibleProjects(allProjects), [allProjects])
  // Shared projects carry a badge (project-sharing); read from the cached memberships.
  const memberMap = useMembershipMap()
  // Per-device collapse state lives in the local meta table (never synced); reading it
  // through a live query keeps every Sidebar instance in step.
  // A device that never stored a state reads every parent as collapsed (roots only).
  const collapsedLive = useCollapsedProjects(projects)
  const collapsed_ = useMemo(() => collapsedLive?.set ?? new Set<string>(), [collapsedLive])
  // The groups wait for the rows and this device's collapse state, so the tree never opens and then folds (motion-polish D2);
  // once shown they stay, so a later change to the projects does not remount them (and lose an open menu's trigger).
  const rowsLoaded = useSidebarRowsLoaded()
  const [groupsReady, setGroupsReady] = useState(false)
  if (!groupsReady && rowsLoaded && collapsedLive?.of === projects) setGroupsReady(true)
  const tree = useMemo(() => buildProjectTree(projects), [projects])
  useRevealProject(route)
  // Unread activity in shared projects (activity-feed): a live query over the local
  // activity log and the synced seen markers, so it moves with every sync.
  const unread = useUnreadCounts()
  const { labels, counts: labelCounts, duplicates } = useLabelData()
  const labelDrag = useLabelDrag()
  const views = useViews()
  const find = useSidebarFind({ tree, collapsed: collapsed_, labels, views, rail: collapsed })
  const { finding, query, setQuery, found, shownRows, shownLabels, shownViews, isActiveMatch, onFindKey, findInput } = find
  const { own, counts, viewCounts, today } = useSidebarCounts({ userId: user.id, tree, collapsed: collapsed_, views, labels, allProjects })
  const projectEdits = useProjectEdits()
  // Pinned notes are the Notes space's Pinned group (notes-space D4); the Favourites group keeps the rest.
  const allFavourites = useFavourites()
  const favourites = useMemo(() => allFavourites.filter((f) => f.kind !== 'note'), [allFavourites])
  const [addingLabel, setAddingLabel] = useState(false)
  const groupShown = (n: number) => (found ? n > 0 : true)
  // A group with nothing in it takes no room (sidebar-compact-desktop): Filters appears with
  // the first saved filter, Labels with the first label, Favourites with the first pin.
  const filtersShown = found ? shownViews.length > 0 : views.length > 0
  const labelsShown = found ? shownLabels.length > 0 : labels.length > 0 || addingLabel
  const isOpen = (id: GroupId) => (found ? true : groupOpen[id])
  const { item, primary, rest } = useDestinations({ route, collapsed, drawer, hints, prefsRow, today, counts, shared: memberMap.size > 0, unreadTotal: unread.total, on, all })

  return (
    // One scroller (ux-overhaul, app-shell "Sidebar structure"): the workspace row stays
    // at the top, the account at the bottom, and everything between them scrolls as one,
    // the destinations included, so many promoted destinations on a short screen never
    // leave the projects without room (sidebar-small-screens, GitHub issue 2193).
    <div className="flex h-full flex-col" data-sidebar-collapsed={collapsed || undefined}>
      <div className={`shrink-0 pt-[max(0.75rem,var(--safe-top))] ${collapsed ? 'px-1.5' : 'px-3'}`}>
        {/* The header row is the workspace control (sidebar-v2 D1, workspaces D6), then Add task in the Tasks space and search (sidebar-room D1);
            the rail stacks the same three at its top (D3). The phone drawer leaves adding to the add button. */}
        <SidebarHeader left={<WorkspaceControl route={route} />} rail={<WorkspaceMark workspace={workspace.workspace} all={workspace.all} size={24} />} railLabel={workspace.name}
          collapsed={collapsed} onAdd={space === 'tasks' && !drawer ? onAddTask : undefined} addLabel={t('Add task')} addShortcut={keysOf('list.quick-add')} addSlot={!drawer}
          onSearch={onSearch} searchLabel={t('Search and commands')} searchShortcut={keysOf('global.palette')}
          nav={installed && !drawer ? <Suspense fallback={HISTORY_SLOT}><HistoryButtons /></Suspense> : undefined} />
      </div>
      <div ref={scroller} className={`ui-scroller relative min-h-0 flex-1 overflow-y-auto overscroll-contain pb-2 ${collapsed ? 'px-1.5' : 'px-3'}`} data-sidebar-scroll onPointerDown={holdForRowMenu} onContextMenu={contextForRowMenu}>
      {/* The block above the groups: its top padding, not the scroller's, keeps a focus ring's room at the top edge while the group headers stick at 0. */}
      <div className="pt-1">
        <SpaceSwitch space={space} collapsed={collapsed} />
        {space === 'notes' ? (
          <nav className="space-y-0.5" aria-label={t('Notes')} data-sidebar-primary>
            {item({ view: 'notes', graph: false }, t('All notes'), 'notebook-pen')}{prefsRow?.daily_notes === true && item({ view: 'notes', day: logicalToday() }, t('Today\'s note'), 'calendar-days') /* daily-notes D5: under All notes */}{prefsRow?.daily_notes === true && item({ view: 'notes', journal: true }, t('Journal'), 'book-open') /* note-journal D1: under Today's note */}
            {item({ view: 'notes', graph: true }, t('Graph'), 'waypoints') /* notes-graph-page D1: the page's Graph mode */}
            {item({ view: 'notes', resurface: true }, t('Resurface'), 'history', undefined, <Suspense fallback={null}><ResurfaceDot /></Suspense>) /* notes-resurface D4: a dot while notes wait, in its own chunk */}
          </nav>
        ) : space === 'habits' ? (
          <nav className="space-y-0.5" aria-label={t('Habits')} data-sidebar-primary>
            {item({ view: 'habits' }, t('Habits'), 'leaf')}
          </nav>
        ) : space === 'goals' ? (
          <nav className="space-y-0.5" aria-label={t('Goals')} data-sidebar-primary>
            {item({ view: 'goals' }, t('Goals'), 'flag')}
          </nav>
        ) : space === 'people' ? (
          <nav className="space-y-0.5" aria-label={t('People')} data-sidebar-primary>
            {item({ view: 'people' }, t('All people'), 'users')}
          </nav>
        ) : <nav className="space-y-0.5" aria-label={t('Primary')} data-sidebar-primary>
          {primary.map((d) => <Fragment key={d.id}>{d.node}</Fragment>)}
          {moreAsMenu && rest.length > 0 && (
            <MoreMenu entries={rest} collapsed={collapsed} hints={hints}
              active={rest.some((m) => m.route.view === route.view)} extra={<StartGuideMoreMenuItems />} />
          )}
        </nav>}
      </div>
      {all ? null : space === 'notes' ? <Suspense fallback={null}><NotesSidebar route={route} collapsed={collapsed} /></Suspense>
        : space === 'habits' ? <Suspense fallback={null}><HabitsSidebar route={route} collapsed={collapsed} /></Suspense>
        : space === 'goals' ? <Suspense fallback={null}><GoalsSidebar route={route} collapsed={collapsed} /></Suspense>
        : space === 'people' ? <Suspense fallback={null}><PeopleSidebar route={route} collapsed={collapsed} /></Suspense> : <>
      {finding && !collapsed && (
        <div className="pt-3" data-sidebar-find>
          <input ref={findInput} className="ui-input py-1.5 text-body" type="search" placeholder={t('Find a project, label or view…')} aria-label={t('Find in the sidebar')}
            value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onFindKey} enterKeyHint="go" autoComplete="off" />
          {found?.empty && <p className="px-2 pt-2 text-meta text-faint" role="status">{t('Nothing matches.')}</p>}
        </div>
      )}
      {!moreAsMenu && <SidebarGroup title={t('More')} collapsible open={moreOpen} onToggle={() => setMoreOpen(!moreOpen)} collapsed={collapsed} tight testId="sidebar-more">
        {rest.map((m) => <Fragment key={m.id}>{m.node}</Fragment>)}
        {/* The first-day checklist (moments-and-onboarding D5): after the destinations, until done or hidden. */}
        <StartGuideMoreItem collapsed={collapsed} />
      </SidebarGroup>}
      {/* Favourites first (sidebar-favourites D5); while finding, the matches show in their own groups. */}
      {groupsReady && !found && favourites.length > 0 && (
        <FavouritesGroup favourites={favourites} route={route} collapsed={collapsed} projects={projects}
          tree={tree} ownCounts={own.own} labelCounts={labelCounts} viewCounts={viewCounts} projectCountMode={projectCountMode} countsAll={countsAll} />
      )}
      {/* Projects stays while finding: its header holds the field's opener. */}
      {groupsReady && (finding || groupShown(shownRows.length)) && <ProjectsGroup route={route} collapsed={collapsed} drawer={drawer} tree={tree} projects={projects} collapsedSet={collapsed_}
        memberMap={memberMap} byProject={counts.byProject} unread={unread.byProject} find={find} edits={projectEdits}
        open={isOpen('projects')} onToggle={() => toggleGroup('projects')} onOpen={() => setGroupOpen('projects', true)} countsAll={countsAll} countMode={projectCountMode} />}
      {groupsReady && labelsShown && <SidebarGroup title={t('Labels')} collapsible open={isOpen('labels')} onToggle={() => toggleGroup('labels')} count={labels.length} collapsed={collapsed}
        actions={<>
          <SidebarGroupAction active={route.view === 'labels'} onClick={() => navigateFromSidebar({ view: 'labels' })} aria-label={t('All labels')}>{t('All')}</SidebarGroupAction>
          <SidebarGroupAction onClick={() => { setGroupOpen('labels', true); setAddingLabel(true) }} aria-label={t('New label')}><Icon name="plus" size="xs" /></SidebarGroupAction>
        </>}>
        {!collapsed && shownLabels.map((l) => <LabelRow key={l.id} quiet={!countsAll} swap={countsAll} label={l} labels={labels} count={labelCounts.get(l.id)} duplicate={duplicates.has(l.id)} route={route} drop={labelDrag.drop} onDragStart={labelDrag.start} findActive={isActiveMatch('label', l.id)} onOpen={() => navigateFromSidebar({ view: 'label', id: l.id })} />)}
        {addingLabel && !collapsed && <NewLabelForm onDone={() => setAddingLabel(false)} appearance className="px-1 pt-1" />}
      </SidebarGroup>}
      {groupsReady && filtersShown && <SidebarGroup title={t('Views')} collapsible open={isOpen('filters')} onToggle={() => toggleGroup('filters')} count={views.length} collapsed={collapsed}
        actions={<SidebarGroupAction active={route.view === 'views'} onClick={() => navigateFromSidebar({ view: 'views' })} aria-label={t('All views')}>{t('All')}</SidebarGroupAction>}>
        {shownViews.map((v) => {
          const active = route.view === 'view' && route.id === v.id
          const c = viewCounts.get(v.id)
          return (
            <div key={v.id} data-menu-row className={`group flex items-center${countsAll ? ' ui-swap-row' : ''}`}>
              <SidebarItem data-view-id={v.id} active={active} collapsed={collapsed} onClick={() => navigateFromSidebar({ view: 'view', id: v.id })} label={v.name}
                data-find-active={isActiveMatch('view', v.id) || undefined} className={isActiveMatch('view', v.id) ? 'ring-2 ring-focus' : undefined}
                leading={<span data-hue={v.color ? hueFor(v.color) : undefined} className={`flex shrink-0 items-center${v.color ? ' text-hue-solid' : ''}`}><ViewMark view={v} /></span>}
                count={!isDashboard(v) && c && c.ok ? c.count : undefined} countMode={countsAll ? 'swap' : 'hidden'} countLabel={openTasksLabel(c && c.ok ? c.count : undefined)}
                badge={!isDashboard(v) && c && !c.ok ? <span className="text-meta text-danger"><ReadAs label={c.error}>!</ReadAs></span> : undefined} />
              {!collapsed && <ViewMenu view={v} className={countsAll ? 'ui-swap-menu' : 'hover-reveal'} />}
            </div>
          )
        })}
      </SidebarGroup>}
      </>}
      </div>
      {/* The day's schedule (sidebar-schedule, issue 536): pinned above the footer, outside the scroller; not in the rail or the phone drawer, and hideable in Settings (#3292). */}
      {!collapsed && !drawer && on('calendar') && readSidebarScheduleShown(prefsRow) && <SidebarSchedule />}
      <SidebarFooter route={route} user={user} collapsed={collapsed} onShortcuts={onShortcuts} onFeedback={onFeedback} onAssistant={onAssistant} onSignOut={onSignOut} />
    </div>
  )
}
