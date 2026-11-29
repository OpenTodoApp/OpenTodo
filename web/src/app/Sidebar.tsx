import { useHabitsEnabled } from '../lib/habitPrefs'
import { useWorkspaceFilter } from './useWorkspaceFilter'
import { Button, hueFor, Icon, type IconName, MenuItem, MenuSeparator, pushOverlay, ReadAs, SIDEBAR_GROUP_ACTION, SIDEBAR_HEADING, SidebarGroup, SidebarGroupAction, SidebarHeader, SidebarItem, StatusDot, Menu, Tooltip, useMediaQuery, useScrollEdges } from '../ui'
import { ProjectMark } from './ProjectMark'
// ProjectHeader imports through this re-export to preserve the entry chunk split (see the bundle budget).
export { ProjectMark } from './ProjectMark'
import { keysOf, SHORTCUTS } from '../lib/shortcuts'
import { useShortcutHints } from './shortcuts/hints'

/** The `g` key of each destination, from the registry's `go.*` rows. */
const GO_KEYS: Record<string, string> = Object.fromEntries(SHORTCUTS.filter((s) => s.id.startsWith('go.')).map((s) => [s.id.slice(3), s.keys[0]]))
import { requestTemplateDialog } from './TemplateDialogHost'
import { ProjectPickerField } from './ProjectPickerField'
import { type FormEvent, Fragment, type KeyboardEvent, type ReactNode, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { lazy } from '../lib/lazy'
import { orderDestinations, readAppearance, readSidebarCounts, type DestinationId, type Promotable } from '../lib/appearance'
import { useAssistantStatus } from '../lib/assistantStatus'
import { readCalendarMode } from '../lib/calendarMode'
import { allProjectRows, useFieldDefs, useLiveSections, useMembershipMap, useProjects, useReviewRow, useSidebarRowsLoaded, useUserPrefsRow } from '../lib/localData'
import { createProject } from '../lib/ops'
import { dailyDue, dayClosed, monthlyDue, reviewAgo, reviewDue } from '../lib/review'
import { formatInstant, logicalToday } from '../lib/dates'
import { readMethodMode, type MethodMode } from '../lib/method/mode'
import { SidebarFooter } from './SidebarFooter'
import { useCurrentWorkspace, WorkspaceControl, WorkspaceMark } from './WorkspaceControl'
import { buildProjectTree, collapseAllProjects, expandAllProjects, expandAncestorsOf, projectPath, rollUpCounts, siblingEdges, toggleCollapsedProject, visibleProjects, type ProjectNode, useCollapsedProjects } from '../lib/projects'
import { flattenTree } from '../lib/tree'
import type { Label, Project, Review, Task, User, View } from '../lib/types'
import { useTrackedTotals } from '../lib/timeEntries'
import { evaluateViews, isDashboard } from '../lib/views'
import { LabelRow, NewLabelForm, useLabelData, useLabelDrag } from './LabelsView'
import { ViewMark, ViewMenu } from './ViewsView'
import { FavouritesGroup } from './FavouritesGroup'
import { ProjectRowMenu } from './ProjectRowMenu'
import { SidebarAppearance } from './sidebarAppearanceLazy'
import { renameProject } from './menus/projectAppearance'
import { sortProjectsByName } from './menus/projectMenu'
import { useFavourites } from './useFavourites'
import { useAssigneeDirectory, useToday, useViewerZone, useViews } from './useViews'
import { MAX_INDENT } from './TaskRow'
import { navigate, type Route } from './router'
import { taskIndexOf, useLiveTasks, useOpenTasks } from '../lib/liveTasks'
import { useSettledValue } from '../lib/useSettledValue'
import { beginDrag } from '../lib/dnd'
import { contextForRowMenu, holdForRowMenu } from './rowMenuHold'
import { moveProjectBy, moveProjectTo } from '../lib/move'
import { canEditProject, canEditTasks, roleOf } from '../lib/sharing'
import { taskDrop } from './taskDrop'
import { dragFeedback, dropTarget, sameDrop, zoneUnder, type DropAt } from './listDrop'
import { prefersReducedMotion } from './motion'
import { formatUnread, useUnreadCounts } from '../lib/feed'
import { matchSidebar } from '../lib/sidebarFind'
import { sidebarFind } from './signals'
import { t } from '../lib/i18n'
import { act } from './actionError'
import { patchSidebarCounts, sidebarCounts, type CountLookups, type SidebarCounts } from '../lib/sidebarCounts'
import { Derived } from '../lib/taskDelta'
import { liveProgress } from '../lib/subtasks'
import { StartGuideMoreItem, StartGuideMoreMenuItems } from './FirstDay'
import { readString, writeString } from '../lib/deviceStorage'
import { SidebarSchedule } from './calendar/SidebarSchedule'
import { useResetOnChange } from '../lib/useResetOnChange'
import { useShownSpace } from '../lib/sidebarSpace'
import { SpaceSwitch } from './SpaceSwitch'
import { useFeatures, type FeatureId } from '../lib/features'
import { ROUTE_FEATURES } from './screens'
import { inlineKey } from '../lib/direction'
import { composing } from '../lib/composeKey'

/** The Notes space's groups (notes-space D1), loaded when the space is first shown. */
const NotesSidebar = lazy(() => import('./notes/NotesSidebar').then((m) => ({ default: m.NotesSidebar })))


/**
 * From 768 px with a fine pointer, More is a menu after the primary destinations instead
 * of a group in the scroller (sidebar-compact-desktop): the projects keep their room.
 * Touch keeps the inline group, which scrolls with the rest (sidebar-drawer-scroll).
 */
export const MORE_MENU_QUERY = '(min-width: 48rem) and (pointer: fine)'

/** Indentation per level in the sidebar (16 px, ux-feedback-2 D6); capped so a deep tree still fits a 360 px screen. */
const INDENT_REM = 1

/** The indent level a project dropped before or after row `n` lands on (listDrop dropTarget): after an open parent it is its first child's. */
function dropLevel(n: { depth: number; children: unknown[] }, zone: 'before' | 'after', isCollapsed: boolean, rail: boolean): number {
  if (rail) return 0
  return Math.min(zone === 'after' && n.children.length > 0 && !isCollapsed ? n.depth + 1 : n.depth, MAX_INDENT)
}
/** The Inbox destination takes dropped tasks (ux-feedback-2 D4): a task dropped on it leaves its project. */
const INBOX_DROP = { 'data-task-drop': taskDrop.inbox, className: 'data-drop-active:ring-2 data-drop-active:ring-accent' }
// Today takes a dragged task too: it is planned for today (drop-on-today).
const TODAY_DROP = { 'data-task-drop': taskDrop.today, className: 'data-drop-active:ring-2 data-drop-active:ring-accent' }

/** 2 px between project rows; 6 px after the last row of an expanded top-level project's subtree (ux-feedback-2 D6). */
const rowGap = (rows: readonly { depth: number }[], i: number) => (rows[i].depth > 0 && (rows[i + 1]?.depth ?? 0) === 0 ? 'mb-1.5' : 'mb-0.5')

/** One guide line per ancestor level beside a sub-project's row, bridging the 2 px gap below it; decoration only. */
function GuideLines({ levels }: { levels: number }) {
  return <>{Array.from({ length: levels }, (_, a) => (
    <span key={a} aria-hidden="true" data-guide-line={a} className="pointer-events-none absolute -bottom-0.5 top-0 w-px bg-(--ot-border)"
      style={{ insetInlineStart: `calc(${a * INDENT_REM}rem + ${GUIDE_OFFSET_PX}px)` }} />
  ))}</>
}

/**
 * Where an ancestor's guide line runs, from the row's left edge at that ancestor's
 * indentation (ux-feedback-2 D6): past the chevron slot (16 px) and the item's
 * padding (8 px), at the centre of its 20 px leading dot or icon.
 */
const GUIDE_OFFSET_PX = 34

/**
 * Whether a group is open on this device (app-shell "Sidebar structure"): More is closed
 * by default, Projects open, Labels and Filters closed until the device stores a state,
 * since their items can be pinned to Favourites (sidebar-favourites D5). Favourites
 * itself has no chevron and is always open.
 */
const MORE_KEY = 'ot.sidebar.more'
type GroupId = 'filters' | 'projects' | 'labels'
const groupKey = (id: GroupId) => `ot.sidebar.group.${id}`
function readOpen(key: string, fallback: boolean): boolean {
  const v = readString(key)
  return v === null ? fallback : v === '1'
}
function writeOpen(key: string, open: boolean): void {
  writeString(key, open ? '1' : '0') // device state only
}

/**
 * A count as words, the part of a sidebar row's accessible name that carries it
 * (quiet-sidebar D2). Project counts show on hover, and at all times where there is no
 * hover; filter and label rows show none. A `tip` on a destination (the Review entry's
 * rhythm text, weekly-review "Rhythm markers") is its tooltip.
 */
export const openTasksLabel = (n: number | undefined): string | undefined => (n ? t('{n, plural, one {# open task} other {# open tasks}}', { n }) : undefined)

/**
 * Every saved view with its live open-task count over the sidebar's open tasks, in
 * one pass; tracked time and custom fields are part of the context so `tracked` and field views count too
 * (time-tracking D4).
 */
/** The parents and subtasks of a snapshot, for the Inbox count. */
const lookups = (tasks: readonly Task[]): CountLookups => ({ parentOf: (id) => taskIndexOf(tasks).get(id), hasChildren: (id) => liveProgress(tasks).has(id) })

function useViewCounts(views: View[], today: string, labels: Label[], projects: Project[], tasks: Task[]) {
  const tracked = useTrackedTotals()
  const directory = useAssigneeDirectory()
  // A view that names a workspace counts every workspace's tasks (group-mentions D6).
  const live = useWorkspaceFilter()
  const sections = useLiveSections()
  // Custom field definitions, so a view on a field counts what it lists (issue 901).
  const fields = useFieldDefs()
  // Counted once the writes stop (list-rendering-at-scale D6): evaluating every saved
  // view over 10,000 tasks ran after each completion, in front of the next one. The
  // workspace context is made again with every write too (its partition reads the tasks).
  const { counted, ws } = useSettledValue(useMemo(() => ({ counted: tasks, ws: live }), [tasks, live]))
  return useMemo(() => evaluateViews(views, { today, labels, projects, tasks: counted, sections, fields, ...tracked, ...directory, ...ws }, 0), [views, today, labels, projects, counted, sections, fields, tracked, directory, ws])
}

export function Sidebar({ route, user, onSearch, onAddTask, onShortcuts, onFeedback, onAssistant, onSignOut, collapsed = false, onToggleCollapse }: {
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
  /** The icon rail (app-shell "Resizable sidebar"). */
  collapsed?: boolean
  onToggleCollapse?: () => void
}) {
  const workspace = useCurrentWorkspace()
  // What the current workspace switched off leaves the sidebar (workspace-feature-switches D4).
  const on = useFeatures()
  // The space follows the screen where it belongs to one, else stays as chosen (notes-space D3); without Notes it is Tasks.
  const shownSpace = useShownSpace(route.view)
  const space = on('notes') ? shownSpace : 'tasks'
  const hints = useShortcutHints()
  const assistant = useAssistantStatus()
  const moreAsMenu = useMediaQuery(MORE_MENU_QUERY)
  // Below 768 px the sidebar is the phone drawer, under a tab bar with Today, Inbox and Upcoming (phone-v2 D7).
  const drawer = !useMediaQuery('(min-width: 48rem)')
  const projectCountMode = useMediaQuery('(pointer: coarse)') ? 'always' : 'hover'
  const scroller = useRef<HTMLDivElement>(null)
  const [renamingProject, setRenamingProject] = useState<string | null>(null)
  useScrollEdges(scroller)
  // Promoted destinations (appearance preferences, synced): read with the rest of the row.
  const prefsRow = useUserPrefsRow()
  const review = useReviewRow()
  const appearance = useMemo(() => readAppearance(prefsRow), [prefsRow])
  // Every count on (sidebar-polish D1, D2): counts at rest, the row's menu in their place on hover.
  const countsAll = readSidebarCounts(prefsRow) === 'all'
  const [moreOpen, setMoreOpenState] = useState(() => readOpen(MORE_KEY, false))
  const setMoreOpen = (open: boolean) => { setMoreOpenState(open); writeOpen(MORE_KEY, open) }
  // Every group folds and remembers it per device (sidebar-groups 1.2).
  const [groupOpen, setGroupOpenState] = useState<Record<GroupId, boolean>>(() => ({
    filters: readOpen(groupKey('filters'), false), projects: readOpen(groupKey('projects'), true), labels: readOpen(groupKey('labels'), false),
  }))
  const setGroupOpen = (id: GroupId, open: boolean) => { setGroupOpenState((s) => ({ ...s, [id]: open })); writeOpen(groupKey(id), open) }
  const toggleGroup = (id: GroupId) => setGroupOpen(id, !groupOpen[id])
  // Live projects (archived included) for saved views; the tree shows the visible ones.
  const allProjects = useProjects()
  const projects = useMemo(() => visibleProjects(allProjects), [allProjects])
  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])
  // Shared projects carry a badge (project-sharing); read from the cached memberships.
  const memberMap = useMembershipMap()
  const sharedIds = useMemo(() => new Set(memberMap.keys()), [memberMap])
  // Manual ordering (OpenSpec `manual-ordering`): a project's position is a project
  // field, so only its owner or an admin may move it (project-sharing roles).
  const movable = (id: string) => canEditProject(roleOf(id, memberMap))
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
  // Find in the sidebar (app-shell "Find in the sidebar"): a query narrows the three
  // groups without touching the stored collapse or group state.
  const [finding, setFinding] = useState(false)
  const [query, setQuery] = useState('')
  const [activeMatch, setActiveMatch] = useState(0)
  const findInput = useRef<HTMLInputElement>(null)
  const findOpener = useRef<HTMLButtonElement>(null)
  const searching = finding && query.trim() !== ''
  const rows = useMemo(() => flattenTree(tree.roots, (id) => !searching && collapsed_.has(id)), [tree, collapsed_, searching])

  // Unread activity in shared projects (activity-feed): a live query over the local
  // activity log and the synced seen markers, so it moves with every sync.
  const unread = useUnreadCounts()

  const openTasks = useOpenTasks()
  const liveTasks = useLiveTasks()
  const zone = useViewerZone()
  // Re-read every minute, so the counts move to the new day at midnight.
  const today = useToday()
  // The same Today number the app icon badge shows (app-icon-badge).
  // Worked out from the rows each write changed (incremental-list-updates D2); deferred and
  // parked tasks are not counted (someday-and-evening D2). The Inbox looks up parents among every live task.
  const live = liveTasks ?? openTasks
  const countsOf = useRef(new Derived<SidebarCounts, [string, string, string]>(
    (tasks, today, _zone, userId) => sidebarCounts(tasks, today, userId, lookups(tasks)),
    (prev, changes, tasks, today, _zone, userId) => patchSidebarCounts(prev, changes, tasks, today, userId, lookups(tasks)),
  )).current
  const own = countsOf.get(live, today, zone, user.id)
  const counts = useMemo(() => ({ inbox: own.inbox.size, today: own.today, assigned: own.assigned, byProject: rollUpCounts(own.own, tree, collapsed_) }), [own, tree, collapsed_])

  // Navigating to a sub-project reveals it: its ancestors leave the collapsed set.
  // Only on a real route change, not on mount or on project edits, so a reload (or a
  // remote op) never undoes what the user collapsed on this device.
  const lastRoute = useRef<string | null>(null)
  useEffect(() => {
    const key = route.view === 'project' ? route.id : null
    const prev = lastRoute.current
    lastRoute.current = key ?? ''
    if (key === null || prev === null || prev === key) return
    void allProjectRows().then((all) => expandAncestorsOf(key, all))
  }, [route])

  const [adding, setAdding] = useState(false)
  const { labels, counts: labelCounts, duplicates } = useLabelData()
  const labelDrag = useLabelDrag()

  // Every saved view with its live open-task count (the Filters group lists them all,
  // sidebar-favourites): each list view's compiled query runs over the open tasks this
  // sidebar already observes, in one pass.
  const views = useViews()
  const viewCounts = useViewCounts(views, today, labels, allProjects, openTasks)
  // Pinned notes are the Notes space's Pinned group (notes-space D4); the Favourites group keeps the rest.
  const allFavourites = useFavourites()
  const favourites = useMemo(() => allFavourites.filter((f) => f.kind !== 'note'), [allFavourites])
  const [addingLabel, setAddingLabel] = useState(false)
  const [parentId, setParentId] = useState('')

  const found = useMemo(() => (searching ? matchSidebar(query, {
    rows: rows.map((n) => ({ id: n.id, parent: n.parent, name: n.item.name })),
    labels: labels.map((l) => ({ id: l.id, name: l.name })),
    views: views.map((v) => ({ id: v.id, name: v.name })),
  }) : null), [searching, query, rows, labels, views])
  const shownRows = useMemo(() => (found ? rows.filter((n) => found.projects.has(n.id)) : rows), [found, rows])
  const shownLabels = useMemo(() => (found ? labels.filter((l) => found.labels.has(l.id)) : labels), [found, labels])
  const shownViews = useMemo(() => (found ? views.filter((v) => found.views.has(v.id)) : views), [found, views])
  const groupShown = (n: number) => (found ? n > 0 : true)
  // A group with nothing in it takes no room (sidebar-compact-desktop): Filters appears with
  // the first saved filter, Labels with the first label, Favourites with the first pin.
  const filtersShown = found ? shownViews.length > 0 : views.length > 0
  const labelsShown = found ? shownLabels.length > 0 : labels.length > 0 || addingLabel
  const isOpen = (id: GroupId) => (found ? true : groupOpen[id])
  const active = found?.order[Math.min(activeMatch, Math.max(0, (found?.order.length ?? 1) - 1))] ?? null
  const isActiveMatch = (kind: 'project' | 'label' | 'view', id: string) => active?.kind === kind && active.id === id
  useResetOnChange([query], () => setActiveMatch(0))
  const openMatch = (m: { kind: 'project' | 'label' | 'view'; id: string }) => {
    if (m.kind === 'project') navigate({ view: 'project', id: m.id })
    else if (m.kind === 'label') navigate({ view: 'label', id: m.id })
    else navigate({ view: 'view', id: m.id })
  }
  const refocusOpener = useRef(false)
  const closeFind = (refocus = true) => {
    refocusOpener.current = refocus
    setFinding(false)
    setQuery('')
  }
  const openFind = () => setFinding(true)
  // The field takes focus once it is rendered (also after the icon rail expands); closing it puts focus back on its opener.
  useEffect(() => {
    if (finding && !collapsed) findInput.current?.focus()
    else if (!finding && refocusOpener.current) { refocusOpener.current = false; findOpener.current?.focus() }
  }, [finding, collapsed])
  // `g /`, the palette command and the drawer open the field from outside.
  useEffect(() => {
    if (sidebarFind.take('open')) openFind()
    return sidebarFind.subscribe((id) => { if (id === 'open' && sidebarFind.take('open')) openFind() })
  }, [])
  const onFindKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (composing(e)) return
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeFind() }
    else if (e.key === 'Enter' && active) { e.preventDefault(); openMatch(active); closeFind(false) }
    else if (e.key === 'ArrowDown' && found) { e.preventDefault(); setActiveMatch((i) => Math.min(i + 1, found.order.length - 1)) }
    else if (e.key === 'ArrowUp' && found) { e.preventDefault(); setActiveMatch((i) => Math.max(i - 1, 0)) }
  }

  function startAdding() {
    setParentId('') // Top level: nested only by picking a parent (new-project-top-level, #1759)
    setGroupOpen('projects', true)
    setAdding(true)
  }

  const focusRow = (id: string | null) => {
    if (id) document.querySelector<HTMLElement>(`[data-project-id="${id}"]`)?.focus()
  }
  // A moved row is re-inserted in the DOM, which can drop focus: restore it once
  // the reordered tree renders.
  const refocus = useRef<string | null>(null)
  useEffect(() => {
    if (!refocus.current) return
    const id = refocus.current
    refocus.current = null
    if (document.activeElement?.getAttribute('data-project-id') !== id) focusRow(id)
  }, [rows])

  // Drag and drop of sidebar projects (lib/dnd): the top or bottom quarter of a row
  // places before / after it (among its siblings), the middle nests inside it
  // (project-hierarchy re-parenting). Keyboard alternatives: Alt+Up/Down, and `m`.
  const [dropAt, setDropAt] = useState<DropAt | null>(null)
  // While a project is dragged, its drop position is the only indicator: the ring
  // lib/dnd's drop-active state draws for tasks dropped on a project stays off (issue 544).
  const [movingProject, setMovingProject] = useState(false)
  const feedback = dragFeedback(prefersReducedMotion())
  const treeRef = useRef(tree)
  treeRef.current = tree
  const collapsedRef = useRef(collapsed_)
  collapsedRef.current = collapsed_
  function startDrag(e: React.PointerEvent, n: ProjectNode) {
    if (!movable(n.id)) return
    const own = new Set(flattenTree([n]).map((x) => x.id))
    let current: DropAt | null = null
    const show = (d: DropAt | null) => {
      if (sameDrop(d, current)) return
      current = d
      setDropAt(d)
    }
    beginDrag(e, {
      label: n.item.name,
      onMove: (target, _x, y) => {
        setMovingProject(true)
        const id = target?.startsWith('project:') ? target.slice('project:'.length) : null
        const zone = id && !own.has(id) ? zoneUnder('data-project-row', id, y, true) : null
        show(id && zone ? { id, zone } : null)
      },
      onDrop: () => {
        const d = current
        const row = d ? treeRef.current.nodes.get(d.id) : undefined
        if (!d || !row) return
        const entry = dropTarget({ id: row.id, parent: row.parent, expanded: row.children.length > 0 && !collapsedRef.current.has(row.id) }, d.zone)
        if (entry.parent_id) void toggleCollapsedProject(entry.parent_id, false)
        act(moveProjectTo(n.id, entry))
      },
      onEnd: () => { show(null); setMovingProject(false) },
    })
  }

  /** Left collapses (or climbs to the parent), Right expands (or descends to the first child). Alt+Up/Down reorders. */
  function onRowKey(e: KeyboardEvent<HTMLButtonElement>, n: ProjectNode) {
    if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      // Keyboard move among siblings (manual-ordering); the row keeps focus.
      e.preventDefault()
      e.stopPropagation()
      const up = e.key === 'ArrowUp'
      refocus.current = n.id
      act(moveProjectBy(n.id, e.shiftKey ? (up ? 'top' : 'bottom') : up ? -1 : 1))
      return
    }
    if (inlineKey(e) !== 'ArrowLeft' && inlineKey(e) !== 'ArrowRight') return
    e.preventDefault()
    e.stopPropagation()
    const has = n.children.length > 0
    if (inlineKey(e) === 'ArrowLeft') {
      if (has && !collapsed_.has(n.id)) void toggleCollapsedProject(n.id, true)
      else focusRow(n.parent)
    } else if (has && collapsed_.has(n.id)) void toggleCollapsedProject(n.id, false)
    else if (has) focusRow(n.children[0].id)
  }

  const item = (r: Route, label: string, icon: IconName, count?: number, badge?: ReactNode, tip?: string) => {
    // Day, Week, Month, Quarter, Plan and Year are one Calendar destination (ux-overhaul, planner-view).
    const calendar = (v: string) => v === 'day' || v === 'week' || v === 'month' || v === 'quarter' || v === 'plan' || v === 'year'
    // A Loop home address with a move open (/loop/<move>) is still the Loop home.
    // All notes and Graph: the Notes page's two modes, a note open beside them or not (notes-graph-page D1).
    const active = calendar(r.view) ? calendar(route.view) : r.view === 'loop' ? route.view === 'loop' : r.view === 'notes' && route.view === 'notes' ? (r.day ? route.day === r.day : !route.day && !!r.graph === !!route.graph) : JSON.stringify(r) === JSON.stringify(route)
    // With "Show shortcut hints" on, the destination prints its `g` key (keyboard-shortcuts "Hints preference").
    const go = hints && !collapsed && badge == null ? GO_KEYS[r.view] : undefined
    const node = <SidebarItem key={label} icon={icon} label={label} count={count} countLabel={openTasksLabel(count)} badge={go ? <kbd className="ui-kbd" data-go-hint>{go}</kbd> : badge} active={active} collapsed={collapsed} onClick={() => navigate(r)} data-destination={r.view} aria-description={tip && badge == null ? tip : undefined} {...(r.view === 'inbox' ? INBOX_DROP : r.view === 'today' ? TODAY_DROP : {})} />
    // Every destination with a `g` sequence names it in its tooltip (precision-shell D4).
    const goKey = GO_KEYS[r.view]
    return (tip || goKey) && !collapsed ? <Tooltip key={label} label={tip ?? t('Go to {page}', { page: label })} shortcut={goKey} side="right">{node}</Tooltip> : node
  }

  // The More group (app-shell "Sidebar structure"): the less frequent destinations,
  // collapsed by default on this device; a promoted destination (appearance
  // preferences, synced) leaves it for the primary items.
  const promoted = appearance.sidebar ?? [], habitsOn = useHabitsEnabled()
  const unreadBadge = unread.total > 0 ? <UnreadBadge n={unread.total} label={t('unread updates')} /> : undefined
  // The weekly review (stats-and-review): when the last one was, and a marker once it is due.
  const method = readMethodMode(prefsRow)
  // More carries no marker (sidebar-v2 D7): the dot sits on the Review entry, the unread badge on Updates.
  const { text: reviewText, marker: reviewDot } = reviewMarker(review, method, today)
  // Each More destination once, as data: an item in the inline group, or a menu item
  // (with its badge as the item's description) in the desktop menu.
  const moreEntries = moreEntriesOf({ shared: sharedIds.size > 0, reviewDot, reviewText, unreadBadge, unreadTotal: unread.total, ask: !!assistant?.available, habits: habitsOn, on })
  const first = method === 'first', calendarMode = readCalendarMode()
  const moreList = first ? firstModeMore(moreEntries, calendarMode).filter((m) => routeOn(m.route, on)) : moreEntries
  const more = moreList.map((m) => ({ ...m, node: item(m.route, m.label, m.icon, undefined, m.badge, m.tip) }))
  const primaryExtra = first ? [] : more.filter((m) => m.id !== 'ask' && promoted.includes(m.id as Promotable))
  // The phone drawer lists only what the tab bar lacks (phone-v2 D7): Calendar, or the method's destinations.
  const rest = more.filter((m) => !primaryExtra.includes(m) && !(drawer && TAB_BAR_VIEWS.has(m.route.view)))
  const primary = orderedPrimary([...primaryDestinations(first, calendarMode, counts, reviewDot, reviewText).filter((d) => routeOn(d.route, on)).map((d) => ({ id: d.id, node: item(d.route, d.label, d.icon, d.count, d.badge, d.tip), view: d.route.view })),
    ...primaryExtra.map((m) => ({ id: m.id, node: m.node, view: m.route.view }))], first ? null : prefsRow?.sidebar_order ?? '', drawer)

  return (
    // One scroller (ux-overhaul, app-shell "Sidebar structure"): the name and the
    // primary destinations stay at the top, Help and the account at the bottom, and
    // only the More group, filters, projects and labels between them scroll. More
    // scrolls too, so opening it on a short phone screen never leaves the scroller
    // without room (sidebar-drawer-scroll).
    <div className="flex h-full flex-col" data-sidebar-collapsed={collapsed || undefined}>
      <div className={`shrink-0 pt-[max(0.75rem,var(--safe-top))] ${collapsed ? 'px-1.5' : 'px-3'}`}>
        {/* The header row is the workspace control (sidebar-v2 D1, workspaces D6); search beside it, in the rail's footer when collapsed. */}
        <SidebarHeader left={<WorkspaceControl route={route} />} rail={<WorkspaceMark workspace={workspace.workspace} size={24} />} railLabel={workspace.name}
          collapsed={collapsed} onSearch={onSearch} searchLabel={t('Search and commands')} searchShortcut={keysOf('global.palette')} />
        {on('notes') && <SpaceSwitch space={space} collapsed={collapsed} />}
        {/* Add task (add-task-button D1): above the destinations in the Tasks space; the phone drawer leaves it to the add button. */}
        {space === 'tasks' && !drawer && onAddTask && <AddTaskItem collapsed={collapsed} hint={hints} onClick={onAddTask} />}
        {space === 'notes' ? (
          <nav className="space-y-0.5" aria-label={t('Notes')} data-sidebar-primary>
            {item({ view: 'notes', graph: false }, t('All notes'), 'notebook-pen')}{prefsRow?.daily_notes === true && item({ view: 'notes', day: logicalToday() }, t('Today\'s note'), 'calendar-days') /* daily-notes D5: under All notes */}
            {item({ view: 'notes', graph: true }, t('Graph'), 'waypoints') /* notes-graph-page D1: the page's Graph mode */}
          </nav>
        ) : <nav className="space-y-0.5" aria-label={t('Primary')} data-sidebar-primary>
          {primary.map((d) => <Fragment key={d.id}>{d.node}</Fragment>)}
          {moreAsMenu && rest.length > 0 && (
            <MoreMenu entries={rest} collapsed={collapsed} hints={hints}
              active={rest.some((m) => m.route.view === route.view)} extra={<StartGuideMoreMenuItems />} />
          )}
        </nav>}
      </div>
      <div ref={scroller} className={`ui-scroller relative min-h-0 flex-1 overflow-y-auto overscroll-contain pb-2 ${collapsed ? 'px-1.5' : 'px-3'}`} data-sidebar-scroll onPointerDown={holdForRowMenu} onContextMenu={contextForRowMenu}>
      {space === 'notes' ? <Suspense fallback={null}><NotesSidebar route={route} collapsed={collapsed} /></Suspense> : <>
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
      {groupsReady && (finding || groupShown(shownRows.length)) && <SidebarGroup title={t('Projects')} collapsible open={isOpen('projects')} onToggle={() => toggleGroup('projects')} count={projects.length} collapsed={collapsed} actions={(<>
        <SidebarGroupAction active={route.view === 'projects'} onClick={() => navigate({ view: 'projects' })} aria-label={t('All projects')}>{t('All')}</SidebarGroupAction>
        <SidebarGroupAction ref={findOpener} onClick={() => (finding ? closeFind() : openFind())} aria-label={t('Find in the sidebar')} aria-pressed={finding} active={finding}><Icon name="search" size="xs" /></SidebarGroupAction>
        <ProjectsGroupMenu projects={projects} sortable={tree.roots.filter((n) => movable(n.id)).length > 1} onNew={startAdding} />
      </>)}>
        <ul role="tree">
          {shownRows.map((n, i) => {
            const p = n.item
            const levels = collapsed ? 0 : Math.min(n.depth, MAX_INDENT)
            const has = n.children.length > 0
            const isCollapsed = collapsed_.has(n.id)
            const count = counts.byProject.get(n.id)
            const drop = dropAt?.id === n.id ? dropAt.zone : null
            const editing = renamingProject === n.id && !collapsed && movable(n.id)
            return (
              <li data-drag-id="sidebar-project" key={n.id} role="treeitem" aria-level={n.depth + 1} aria-expanded={has ? !isCollapsed : undefined}
                data-project-row={n.id} data-menu-row data-drop-target={`project:${n.id}`} data-task-drop={canEditTasks(roleOf(n.id, memberMap)) ? taskDrop.project(n.id) : undefined}
                onPointerDown={!editing && movable(n.id) ? (e) => startDrag(e, n) : undefined}
                className={`group relative flex items-center rounded-control ${countsAll ? 'ui-swap-row ' : ''}${movingProject ? '' : 'data-drop-active:ring-2 data-drop-active:ring-accent'} ${rowGap(shownRows, i)} ${drop === 'inside' ? feedback.inside : ''}`} style={{ paddingInlineStart: collapsed ? 0 : `${levels * INDENT_REM}rem` }}>
                <GuideLines levels={levels} />
                {(drop === 'before' || drop === 'after') && (
                  // The task list's line with a dot, starting at the level the project lands on.
                  <span aria-hidden="true" data-drop-indicator={drop} data-drop-level={dropLevel(n, drop, isCollapsed, collapsed)}
                    className={`${feedback.line} ${drop === 'before' ? '-top-px' : '-bottom-px'}`}
                    style={{ insetInlineStart: `${dropLevel(n, drop, isCollapsed, collapsed) * INDENT_REM + 0.25}rem` }} />
                )}
                {!collapsed && (
                  // On touch the slot widens with its 44 px chevron, which then reaches at most 4 px under the destination (ux-fixes-phone, audit M11).
                  <span className="flex h-6 w-4 shrink-0 items-center justify-center pointer-coarse:w-9">
                    {has && (
                      <button type="button" tabIndex={-1} aria-label={isCollapsed ? t('Expand {name}', { name: p.name }) : t('Collapse {name}', { name: p.name })}
                        onClick={() => void toggleCollapsedProject(n.id)}
                        className="flex h-5 w-4 items-center justify-center rounded-chip text-meta text-faint hover:bg-sunken hover:text-muted dark:hover:bg-raised pointer-fine:-mx-1 pointer-fine:h-6 pointer-fine:w-6 pointer-coarse:-mx-1 pointer-coarse:-my-2.5 pointer-coarse:h-11 pointer-coarse:w-11">
                        <Icon name="chevron-right" size="xs" className={`transition-transform duration-(--duration-ui) ${isCollapsed ? '' : 'rotate-90'}`} />
                      </button>
                    )}
                  </span>
                )}
                {editing ? (
                  <ProjectNameEditor project={p} drawer={drawer} onDone={(restoreFocus) => {
                    setRenamingProject((id) => id === n.id ? null : id)
                    if (restoreFocus) requestAnimationFrame(() => focusRow(n.id))
                  }} />
                ) : <SidebarItem
                  data-project-id={n.id}
                  data-find-active={isActiveMatch('project', n.id) || undefined}
                  className={isActiveMatch('project', n.id) ? 'ring-2 ring-focus' : found && !found.matched.has(n.id) ? 'text-faint' : undefined}
                  depth={n.depth}
                  active={route.view === 'project' && route.id === n.id}
                  collapsed={collapsed}
                  onClick={() => navigate({ view: 'project', id: n.id })}
                  onKeyDown={(e: KeyboardEvent<HTMLButtonElement>) => onRowKey(e, n)}
                  label={p.name}
                  title={collapsed ? undefined : projectPath(p, projectById)}
                  leading={<ProjectMark project={p} />}
                  badge={<>
                    {sharedIds.has(n.id) && <span className="text-faint"><Icon name="users" size={14} /><span className="sr-only">{t('Shared project')}</span></span>}
                    {unread.byProject.get(n.id) ? <StatusDot label={t('Unread changes')} data-unread /> : null}
                  </>}
                  count={count} countMode={countsAll ? 'swap' : projectCountMode} countLabel={openTasksLabel(count)}
                  aria-description={count && isCollapsed && has ? t('Open tasks including sub-projects') : undefined}
                />}
                {!collapsed && <ProjectRowMenu project={p} movable={movable(n.id)} edges={siblingEdges(tree, n)} appearance
                  onRename={() => setRenamingProject(n.id)} className={countsAll && !editing ? 'ui-swap-menu' : 'hover-reveal'} />}
              </li>
            )
          })}
        </ul>
        {adding && !collapsed && <NewProjectForm projects={projects} parentId={parentId} onParent={setParentId} onDone={() => setAdding(false)} />}
        {projects.length === 0 && !adding && !collapsed && <p className="px-2 py-1 text-meta text-faint">{t('No projects yet.')}</p>}
      </SidebarGroup>}
      {groupsReady && labelsShown && <SidebarGroup title={t('Labels')} collapsible open={isOpen('labels')} onToggle={() => toggleGroup('labels')} count={labels.length} collapsed={collapsed}
        actions={<>
          <SidebarGroupAction active={route.view === 'labels'} onClick={() => navigate({ view: 'labels' })} aria-label={t('All labels')}>{t('All')}</SidebarGroupAction>
          <SidebarGroupAction onClick={() => { setGroupOpen('labels', true); setAddingLabel(true) }} aria-label={t('New label')}><Icon name="plus" size="xs" /></SidebarGroupAction>
        </>}>
        {!collapsed && shownLabels.map((l) => <LabelRow key={l.id} quiet={!countsAll} swap={countsAll} label={l} labels={labels} count={labelCounts.get(l.id)} duplicate={duplicates.has(l.id)} route={route} drop={labelDrag.drop} onDragStart={labelDrag.start} findActive={isActiveMatch('label', l.id)} />)}
        {addingLabel && !collapsed && <NewLabelForm onDone={() => setAddingLabel(false)} appearance className="px-1 pt-1" />}
      </SidebarGroup>}
      {groupsReady && filtersShown && <SidebarGroup title={t('Views')} collapsible open={isOpen('filters')} onToggle={() => toggleGroup('filters')} count={views.length} collapsed={collapsed}
        actions={<SidebarGroupAction active={route.view === 'views'} onClick={() => navigate({ view: 'views' })} aria-label={t('All views')}>{t('All')}</SidebarGroupAction>}>
        {shownViews.map((v) => {
          const active = route.view === 'view' && route.id === v.id
          const c = viewCounts.get(v.id)
          return (
            <div key={v.id} data-menu-row className={`group flex items-center${countsAll ? ' ui-swap-row' : ''}`}>
              <SidebarItem data-view-id={v.id} active={active} collapsed={collapsed} onClick={() => navigate({ view: 'view', id: v.id })} label={v.name}
                data-find-active={isActiveMatch('view', v.id) || undefined} className={isActiveMatch('view', v.id) ? 'ring-2 ring-focus' : undefined}
                leading={<span data-hue={v.color ? hueFor(v.color) : undefined} className={v.color ? 'text-hue-solid' : undefined}><ViewMark view={v} /></span>}
                count={!isDashboard(v) && c && c.ok ? c.count : undefined} countMode={countsAll ? 'swap' : 'hidden'} countLabel={openTasksLabel(c && c.ok ? c.count : undefined)}
                badge={!isDashboard(v) && c && !c.ok ? <span className="text-meta text-danger"><ReadAs label={c.error}>!</ReadAs></span> : undefined} />
              {!collapsed && <ViewMenu view={v} className={countsAll ? 'ui-swap-menu' : 'hover-reveal'} />}
            </div>
          )
        })}
      </SidebarGroup>}
      </>}
      </div>
      {/* The day's schedule (sidebar-schedule, issue 536): pinned above the footer, outside the scroller; not in the rail or the phone drawer. */}
      {!collapsed && !drawer && on('calendar') && <SidebarSchedule />}
      <SidebarFooter route={route} user={user} collapsed={collapsed} onSearch={onSearch} onShortcuts={onShortcuts} onFeedback={onFeedback} onAssistant={onAssistant} onToggleCollapse={onToggleCollapse} onSignOut={onSignOut} />
    </div>
  )
}

/** The Projects header's menu: add, fold, and sort the top level by name once (sort-projects-by-name). */
function ProjectsGroupMenu({ projects, sortable, onNew }: { projects: Project[]; sortable: boolean; onNew: () => void }) {
  return (
    <Menu kind="menu" label={t('Add or fold projects')} title={t('Projects')} trigger={<Icon name="plus" size="xs" />}
      triggerClassName={SIDEBAR_GROUP_ACTION} width="sm:w-56">
      <MenuItem label={t('New project')} icon="plus" onSelect={onNew} />
      <MenuItem label={t('From a template…')} icon="copy" onSelect={requestTemplateDialog} />
      <MenuSeparator />
      <MenuItem label={t('Collapse all')} icon="chevrons-down-up" onSelect={() => void collapseAllProjects(projects)} />
      <MenuItem label={t('Expand all')} icon="chevrons-up-down" onSelect={() => void expandAllProjects()} />
      {sortable && <MenuItem label={t('Sort by name')} icon="list-ordered" onSelect={() => sortProjectsByName(null)} />}
    </Menu>
  )
}

/** Replaces the project link while its name is being edited. */
function ProjectNameEditor({ project, drawer, onDone }: { project: Project; drawer: boolean; onDone: (restoreFocus: boolean) => void }) {
  const [name, setName] = useState(project.name)
  const initial = useRef(project.name)
  const field = useRef<HTMLInputElement>(null)
  const done = useRef(false)
  const finish = useCallback((restoreFocus: boolean) => {
    if (done.current) return false
    done.current = true
    onDone(restoreFocus)
    return true
  }, [onDone])
  useEffect(() => {
    field.current?.focus({ preventScroll: true })
    field.current?.select()
  }, [])
  // The drawer intercepts Escape at window capture. Cancel the edit before closing the drawer.
  useEffect(() => {
    if (drawer) return pushOverlay(() => finish(true)).pop
  }, [drawer, finish])
  function save(restoreFocus: boolean) {
    if (finish(restoreFocus) && name.trim() !== initial.current) act(renameProject(project, name))
  }
  return <input ref={field} data-project-rename className="ui-input min-h-9 min-w-0 flex-1 py-0.5 pointer-fine:min-h-8 max-md:min-h-12"
    aria-label={t('Project name')} value={name} onChange={(e) => setName(e.target.value)} onBlur={() => save(false)}
    onKeyDown={(e) => {
      if (e.nativeEvent.isComposing || (e.key !== 'Enter' && e.key !== 'Escape')) return
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') finish(true)
      else save(true)
    }} />
}

/**
 * The sidebar's inline New project form, under the last project. It opens from the
 * + menu, often below the fold with a long list (GitHub issue 997), and on a phone that
 * menu is a bottom sheet over an app that is inert while it is open, so the field
 * cannot take focus as it renders. Once the menu has closed (its cleanup runs before
 * this effect, in the same pass as the tap, so a phone still opens its keyboard), the
 * field takes focus and the whole form, buttons included, scrolls into view.
 */
function NewProjectForm({ projects, parentId, onParent, onDone }: { projects: Project[]; parentId: string; onParent: (id: string) => void; onDone: () => void }) {
  const [name, setName] = useState('')
  const [color, setColor] = useState<string>()
  const [icon, setIcon] = useState<string | null>(null)
  const form = useRef<HTMLFormElement>(null)
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    field.current?.focus({ preventScroll: true })
    form.current?.scrollIntoView?.({ block: 'nearest' })
  }, [])
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    const id = await createProject({ name, parent_id: parentId || null, color, icon })
    if (parentId) await toggleCollapsedProject(parentId, false)
    onDone()
    navigate({ view: 'project', id })
  }
  return (
    <form ref={form} onSubmit={(e) => void submit(e)} className="space-y-1 scroll-mb-4 px-1 pt-1" data-new-project-form>
      <div className="flex items-center gap-1">
        <SidebarAppearance color={color} onColor={setColor} icon={icon} onIcon={setIcon} />
        <input ref={field} className="ui-input min-w-0 flex-1" placeholder={t('Project name')} value={name} onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => !composing(e) && e.key === 'Escape' && onDone()} />
      </div>
      <ProjectPickerField label={t('Parent project')} projects={projects} value={parentId || null} onChange={(id) => onParent(id ?? '')}
        rankContext="project.parent" inbox={false} noneLabel={t('Top level')} className="py-1 text-meta" />
      <div className="flex gap-1">
        <Button type="submit" variant="primary" size="sm" className="flex-1">{t('Create')}</Button>
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>{t('Cancel')}</Button>
      </div>
    </form>
  )
}

/** Unread activity count (activity-feed): others' changes since the project's activity was last seen. */
function UnreadBadge({ n, label }: { n: number; label: string }) {
  const text = formatUnread(n)
  return (
    <span data-unread-count={n}
      className="rounded-full bg-accent px-1.5 text-hint font-semibold leading-4 text-on-accent"><ReadAs label={`${text} ${label}`}>{text}</ReadAs></span>
  )
}

/** More as a menu (sidebar-compact-desktop): one row after the primary destinations, its badge on the row, each destination a menu item. */
// Each More destination once, as data: an item in the inline group, or a menu item.
export type MoreEntry = { id: Promotable | 'ask' | 'review' | 'stats' | 'upcoming' | 'calendar' | 'places' | 'rules'; route: Route; label: string; icon: IconName; badge?: ReactNode; note?: string; tip?: string }

/** Whether a destination's route is on in the current workspace (workspace-feature-switches D4). */
const routeOn = (r: Route, on: (id: FeatureId | null | undefined) => boolean) => on(ROUTE_FEATURES[r.view])

/**
 * The More group's destinations, each once, as data (app-shell "Sidebar structure"),
 * without those of features the current workspace has off (`on`, all on when absent).
 */
export function moreEntriesOf(o: { shared: boolean; reviewDot: ReactNode; reviewText: string; unreadBadge: ReactNode; unreadTotal: number; ask: boolean; habits: boolean; on?: (id: FeatureId | null | undefined) => boolean }): MoreEntry[] {
  const on = o.on ?? (() => true)
  const all: MoreEntry[] = [
    // The Open Loops views (open-loops-method D7, D9), in every mode.
    { id: 'loop', route: { view: 'loop' }, label: t('Loop home'), icon: 'rotate-ccw' },
    { id: 'next', route: { view: 'next' }, label: t('Next', { context: 'method' }), icon: 'arrow-right' },
    { id: 'waiting', route: { view: 'waiting' }, label: t('Waiting', { context: 'method' }), icon: 'hourglass' },
    { id: 'anytime', route: { view: 'anytime' }, label: t('Anytime'), icon: 'layers' },
    { id: 'someday', route: { view: 'someday' }, label: t('Someday'), icon: 'archive' },
    // Assigned to me only where tasks can be assigned: when the account shares a project.
    ...(o.shared ? [{ id: 'assigned' as const, route: { view: 'assigned' } as Route, label: t('Assigned to me'), icon: 'user-check' as IconName }] : []),
    { id: 'completed', route: { view: 'completed' }, label: t('Completed'), icon: 'circle-check-big' },
    { id: 'review', route: { view: 'review' }, label: t('Review'), icon: 'clipboard-check', badge: o.reviewDot, note: o.reviewText, tip: o.reviewText },
    { id: 'stats', route: { view: 'stats' }, label: t('Statistics'), icon: 'chart-column' },
    // Focus (focus-everywhere D1): after Statistics in every mode, promotable, no count.
    { id: 'focus', route: { view: 'focus' }, label: t('Focus'), icon: 'clock' },
    // Habits (habits-home D9): after Focus while Habits is on, promotable; nothing at all while it is not.
    ...(o.habits ? [{ id: 'habits' as const, route: { view: 'habits' } as Route, label: t('Habits'), icon: 'leaf' as IconName }] : []),
    ...(o.shared ? [{ id: 'feed' as const, route: { view: 'feed' } as Route, label: t('Updates'), icon: 'newspaper' as IconName, badge: o.unreadBadge, note: o.unreadTotal > 0 ? `${formatUnread(o.unreadTotal)} ${t('unread updates')}` : undefined }] : []),
    // Saved locations (task-locations "Locations page"): in More in every mode, never primary.
    { id: 'places', route: { view: 'places' }, label: t('Locations'), icon: 'map-pin' },
    // Automation rules (automation-rules "Rules page"): after Locations in every mode.
    { id: 'rules', route: { view: 'rules' }, label: t('Routines'), icon: 'zap' },
    { id: 'trash', route: { view: 'trash' }, label: t('Trash'), icon: 'trash-2' },
    { id: 'filter', route: { view: 'filter' }, label: t('New view'), icon: 'filter' },
    ...(o.ask ? [{ id: 'ask' as const, route: { view: 'ask' } as Route, label: t('Assistant'), icon: 'message-circle' as IconName }] : []),
  ]
  return all.filter((m) => routeOn(m.route, on))
}

/**
 * The Review entry's marker (weekly-review "Rhythm markers", quiet-sidebar D4): the
 * weekly review in every mode, the Monthly look in Companion and Open Loops first, the
 * Daily check in Open Loops first. One accent dot while something is due, never a
 * badge; `text` names each due rhythm (or when the last review was) for the tooltip,
 * the accessible name and the More menu's description.
 */
function reviewMarker(review: Review | null | undefined, method: MethodMode, today: string): { due: boolean; text: string; marker: ReactNode } {
  // Still loading (undefined, not null): no marker yet, rather than every rhythm due for a moment.
  if (review === undefined) return { due: false, text: t('Review'), marker: null }
  const weeklyDue = reviewDue(review?.completed_at)
  const parts = [
    ...(weeklyDue ? [review?.completed_at ? t('last weekly review {ago}', { ago: reviewAgo(review.completed_at) }) : t('no weekly review yet')] : []),
    ...(method !== 'lists' && monthlyDue(review?.monthly_at) ? [t('the Monthly look is due')] : []),
    ...(method === 'first' && dailyDue(review?.daily_at, today) ? [t('the Daily check is due')] : []),
  ]
  const due = parts.length > 0
  // Close the day (close-the-day D7): "Day closed" for the rest of the local day; a due marker wins and its text names both.
  const closed = review && dayClosed(review, today) ? formatInstant(review.closed_at, 'time') : null
  const text = due
    ? t('Review due · {details}', { details: parts.join('; ') }) + (closed ? `; ${t('the day is closed')}` : '')
    : closed ? t('Day closed, {time}', { time: closed }) : t('Last review {ago}', { ago: reviewAgo(review?.completed_at) })
  return { due, text, marker: due ? <StatusDot label={text} data-review-due /> : null }
}

/**
 * More in Open Loops first (open-loops-method D7, app-shell "Sidebar structure"): the
 * six primary destinations are fixed by the Places, so Upcoming and Calendar join More
 * and the method's own destinations leave it. Promotions are set aside, not cleared.
 */
function firstModeMore(entries: MoreEntry[], calendarMode: Route['view']): MoreEntry[] {
  const primary = new Set(['loop', 'next', 'waiting', 'review'])
  return [
    { id: 'upcoming', route: { view: 'upcoming' }, label: t('Upcoming'), icon: 'calendar-days' },
    { id: 'calendar', route: { view: calendarMode } as Route, label: t('Calendar'), icon: 'calendar-range' },
    ...entries.filter((m) => !primary.has(m.id)),
  ]
}

type PrimaryRow = { id: string; node: ReactNode; view: Route['view'] }

/**
 * The primary destinations as drawn (sidebar-polish D3): outside Open Loops first
 * (`order` not null) the fixed four and the promoted ones follow the user's order; the
 * phone drawer then leaves out what the tab bar holds.
 */
function orderedPrimary(rows: PrimaryRow[], order: string | null, drawer: boolean): PrimaryRow[] {
  const byId = new Map(rows.map((d) => [d.id, d]))
  const ordered = order === null ? rows : orderDestinations(rows.map((d) => d.id as DestinationId), order).map((id) => byId.get(id)!)
  return ordered.filter((d) => !(drawer && TAB_BAR_VIEWS.has(d.view)))
}

/** The destinations the phone tab bar already holds; the drawer leaves them out (phone-v2 D7). */
const TAB_BAR_VIEWS = new Set<Route['view']>(['inbox', 'today', 'upcoming'])

/** The primary destinations (app-shell "Sidebar structure"): by the Places in Open Loops first, else Inbox, Today, Upcoming and Calendar. */
function primaryDestinations(first: boolean, calendarMode: Route['view'], counts: { inbox?: number; today?: number }, reviewDot: ReactNode, reviewText: string): { id: string; route: Route; label: string; icon: IconName; count?: number; badge?: ReactNode; tip?: string }[] {
  const inbox = { id: 'inbox', route: { view: 'inbox' } as Route, label: t('Inbox'), icon: 'inbox' as IconName, count: counts.inbox }
  const today = { id: 'today', route: { view: 'today' } as Route, label: t('Today'), icon: 'calendar-check' as IconName, count: counts.today }
  return first
    ? [
        { id: 'loop', route: { view: 'loop' }, label: t('Loop home'), icon: 'rotate-ccw' }, inbox, today,
        { id: 'next', route: { view: 'next' }, label: t('Next', { context: 'method' }), icon: 'arrow-right' },
        { id: 'waiting', route: { view: 'waiting' }, label: t('Waiting', { context: 'method' }), icon: 'hourglass' },
        { id: 'review', route: { view: 'review' }, label: t('Review'), icon: 'clipboard-check', badge: reviewDot, tip: reviewText },
      ]
    : [inbox, today, { id: 'upcoming', route: { view: 'upcoming' }, label: t('Upcoming'), icon: 'calendar-days' }, { id: 'calendar', route: { view: calendarMode } as Route, label: t('Calendar'), icon: 'calendar-range' }]
}

/** The sidebar's Add task (add-task-button D1): the phone add button's accent mark, the row's quiet tone and the `q` key. The label is a node, so the item does not add a second tooltip in the rail. */
function AddTaskItem({ collapsed, hint, onClick }: { collapsed: boolean; hint: boolean; onClick: () => void }) {
  const key = keysOf('list.quick-add')
  const label = t('Add task')
  const mark = <span className="flex size-[1.125rem] items-center justify-center rounded-full bg-accent text-on-accent"><Icon name="plus" size={12} /></span>
  return (
    <div className="mb-0.5" data-add-task>
      <Tooltip label={label} shortcut={key} side="right">
        <SidebarItem leading={mark} label={<>{label}</>} collapsed={collapsed} onClick={onClick} aria-keyshortcuts={key}
          badge={hint ? <kbd className="ui-kbd" data-go-hint>{key}</kbd> : undefined} data-add-task-button />
      </Tooltip>
    </div>
  )
}

function MoreMenu({ entries, active, collapsed, hints, extra }: {
  entries: { id: string; route: Route; label: string; icon: IconName; note?: string; badge?: ReactNode }[]
  active: boolean
  collapsed: boolean
  hints: boolean
  /** Items after the destinations (the start guide's entry). */
  extra?: ReactNode
}) {
  return (
    <div data-sidebar-more-menu>
      {/* A group heading that opens a menu (sidebar-v2 D7): the heading's type, a chevron, no icon; the rail keeps the ellipsis. */}
      <Menu kind="menu" label={t('More')} namedByContent={!collapsed} title={t('More')} align="start" width="sm:w-64" triggerProps={{ 'aria-current': active ? 'true' : undefined }}
        triggerClassName={collapsed
          ? `flex min-h-8 w-full items-center justify-center rounded-control py-1 ${active ? 'bg-selected text-strong' : 'text-faint hover:bg-hover hover:text-default'}`
          : `mt-2 flex min-h-6 w-full items-center gap-1 rounded-chip px-2 text-start ${SIDEBAR_HEADING} hover:text-muted focus-visible:text-muted ${active ? 'text-strong' : ''}`}
        trigger={collapsed ? <span aria-hidden="true"><Icon name="ellipsis" /></span> : <>
          <span aria-hidden="true"><Icon name="chevron-right" size="xs" /></span>
          <span className="min-w-0 flex-1 truncate">{t('More')}</span>
        </>}>
        {entries.map((m) => (
          <MenuItem key={m.id} icon={m.icon} label={m.label} description={m.note} marker={m.badge}
            shortcut={hints ? GO_KEYS[m.route.view] : undefined} onSelect={() => navigate(m.route)} />
        ))}
        {extra}
      </Menu>
    </div>
  )
}
