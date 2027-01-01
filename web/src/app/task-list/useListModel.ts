// The task list's data (OpenSpec change web-component-structure): live reads from
// lib/liveData and the shared task snapshot, turned into rows and groups by the
// pure functions of lib/listGroups. One hook, so TaskListView only renders.
import { boardColumnChoices, useBoardColumnsBy } from '../../lib/desk'
import { INBOX_HOME, type ProjectCompleted } from '../../lib/sections'
import { useHabitsEnabled } from '../../lib/habitPrefs'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePlace } from '../../lib/locations'
import { liveBlocked } from '../../lib/dependencies'
import { useFlowView } from '../../lib/useFlow'
import { durationPredicate, loadDurationFilter, saveDurationFilter, type DurationFilter } from '../../lib/filters'
import { UPCOMING_FILTER_KEY, useQueryFilter } from '../calendar/queryFilter'
import { INBOX_FILTER_KEY, projectFilterKey, TODAY_FILTER_KEY } from '../../lib/deviceFilters'
import { habitStatsMap, patchHabitStats, type HabitStats } from '../../lib/habits'
import { assigneeColumns, boardColumns, boardPeople, orderColumns, requestColumns, type SectionBucket, completedBySection, completedRows, completedInOrder, completedForView, completedNewestFirst, patchCompletedForView, withCompletedInPlace, completedOpenKey, emptySectionsOpenKey, hideEmptySections, keepGroups, listGroups, patchCompletedBySection, patchTreeParts, patchViewTasks, siblingPositions, tasksForView, treeParts, type ListGroup, type ListScope, type TreeParts, viewPatchContext } from '../../lib/listGroups'
import { buildProjectTree, type ProjectNode } from '../../lib/projects'
import { useAllLabels, useCollapsedSections, useListColumnsPref, useLiveProjects, useMemberships, useProjectPrefsRow, useProjectSectionRows, useProjectCompleted, useProjectViewMode } from '../../lib/liveData'
import { listDisplayOf, DISPLAY_KINDS, type DisplayScope, type ListDisplay } from '../../lib/listDisplay'
import { useListDisplay } from './useListDisplay'
import type { FieldPlacement } from '../../lib/fieldTree'
import { orderRank } from '../../lib/viewOrder'
import { useAccountRowLayout } from '../../lib/rowLayout'
import { useReviewRow, useUserPrefsRow } from '../../lib/localData'
import { focusTasks } from '../../lib/review'
import { useTodayView } from './useTodayView'
import { startTimeHolds } from '../../lib/startTimeHold'
import { bentoList, readBento, readBentoOrder, readFocusStyle } from '../../lib/bento'
import { othersTasksShown, upcomingStartsWithToday } from '../../lib/userPrefs'
import { dayPartsOn } from '../../lib/dayParts'
import { assignedToSomeoneElse } from '../../lib/dayLists'
import { doneGroup, useClosedList, useWaitingNow } from './useClosedList'
import { NO_TASKS, taskIndexOf, useLiveTasks } from '../../lib/liveTasks'
import { Derived } from '../../lib/taskDelta'
import { LOGBOOK_PAGE, logbookGroups } from '../../lib/logbook'
import { filterCompleted, useCompletedDisplay } from '../../lib/completedDisplay'
import { canEditTasks, roleOf } from '../../lib/sharing'
import { liveProgress } from '../../lib/subtasks'
import type { FieldDef, Membership, Project, RowProperty, Section, Task } from '../../lib/types'
import { inToday, otherPeople, upcomingDate } from '../../lib/views'
import { membersFrom } from '../../lib/filter/evaluate'
import { DESKTOP_HEADER_QUERY, useMediaQuery } from '../../ui'
import { useDateTimeFormat } from '../DateTimePrefsProvider'
import { hasTimeColumn } from '../../lib/rowTime'
import { useDeadlineDates } from '../../lib/deadlineDates'
import { useUnusedSlots } from '../../lib/rowSlots'
import { useRowLinks } from '../useCommentCounts'
import { localDueOf } from '../../lib/dates'
import { useSlotStart } from '../../lib/slots'
import type { Route } from '../router'
import { useApplicableFields, useFieldDefs, useFieldPlacement } from '../useFields'
import { useToday, useViewerZone } from '../useViews'
import { useCollapsedRows } from './collapsedRows'
import { useResetOnChange } from '../../lib/useResetOnChange'
import { useUpcomingGroups } from './upcomingProjections'
import { isReusable } from '../../lib/reusable'
import { scoreOf, useUrgencyOf } from '../useUrgency'
import { useSubProjectList } from './useSubProjectList'
import { heldTasks, releaseHolds, useInboxHolds } from '../../lib/inboxHold'
import { useInboxVisit } from './inboxVisit'

/** No completed tasks by section: they are in the tree (completed-in-place D1). */
const NO_DONE: Map<string, Task[]> = new Map()

/**
 * Completed tasks kept in place join the tree, under their parent and in their section
 * (completed-in-place D1), when the project's list shows completed tasks.
 */
function useCompletedInPlace(projectId: string | null, inPlace: boolean, tasks: readonly Task[], allTasks: readonly Task[], keep: ((task: Task) => boolean) | null) {
  return useMemo(() => (inPlace && projectId ? withCompletedInPlace(tasks, allTasks, projectId, keep) : tasks), [inPlace, projectId, tasks, allTasks, keep])
}

export type ListRoute = Extract<Route, ListScope>

/**
 * The Inbox's tasks with the held ones (lib/inboxHold) among them, and their open subtasks,
 * which left with them; in id order as the view keeps them.
 */
function withHeld(tasks: readonly Task[], held: readonly Task[], all: readonly Task[], byId: ReadonlyMap<string, Task>): Task[] {
  const listed = new Set(tasks.map((task) => task.id))
  const heldIds = new Set(held.map((task) => task.id))
  const under = (task: Task): boolean => {
    let up = task.parent_id
    for (let depth = 0; up && depth < 64; depth++) {
      if (heldIds.has(up)) return true
      up = byId.get(up)?.parent_id ?? null
    }
    return false
  }
  const subtasks = all.filter((task) => task.parent_id && !task.deleted_at && !task.completed_at && task.project_id === null && under(task)) // inbox-rule-ok: subtasks that left with a held parent, not the Inbox
  const extra: Task[] = []
  for (const task of [...held, ...subtasks]) {
    if (listed.has(task.id)) continue
    listed.add(task.id)
    extra.push(task)
  }
  return extra.length ? [...tasks, ...extra].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)) : tasks as Task[]
}

/** The Inbox's tasks with its held rows while `inbox` (inbox-scheduled-held D2); ended holds are let go. */
function useInboxHeld(inbox: boolean, viewTasks: Task[], allTasks: readonly Task[], taskMap: ReadonlyMap<string, Task>): Task[] {
  useInboxVisit(inbox)
  const holds = useInboxHolds()
  const holding = useMemo(() => (inbox && holds.size ? heldTasks(holds, (id) => taskMap.get(id)) : null), [inbox, holds, taskMap])
  useEffect(() => { if (holding?.ended.length) releaseHolds(holding.ended) }, [holding])
  return useMemo(() => (holding?.tasks.length ? withHeld(viewTasks, holding.tasks, allTasks, taskMap) : viewTasks), [viewTasks, holding, allTasks, taskMap])
}

/** Whether any task of the list has `id` as its parent. */
function taskHasChildren(tasks: readonly Task[], id: string): boolean {
  return tasks.some((task) => task.parent_id === id)
}

/** Views that offer the duration filter, each with its own per-device setting. */
export function durationFilterKey(route: ListRoute): string | null {
  switch (route.view) {
    case 'inbox':
    case 'today':
    case 'upcoming':
      return route.view
    case 'project':
      return `project:${route.id}`
    default:
      return null
  }
}

/** Duration filter chips (OpenSpec `time-blocking`): per view, per device. */
function useDurationFilter(route: ListRoute) {
  const filterKey = durationFilterKey(route)
  const [duration, setDuration] = useState<DurationFilter | null>(() => (filterKey ? loadDurationFilter(filterKey) : null))
  useEffect(() => {
    setDuration(filterKey ? loadDurationFilter(filterKey) : null)
  }, [filterKey])
  const chooseDuration = useCallback((kind: DurationFilter | null) => {
    if (!filterKey) return
    setDuration(kind)
    saveDurationFilter(filterKey, kind)
  }, [filterKey])
  return { filterKey, duration, chooseDuration }
}

/** Sections, layout and columns of a project (OpenSpec `board-view`, custom-fields); per-device preferences. */
function useProjectLayout(projectId: string | null, sectionHome: string | null) {
  const sections = useProjectSectionRows(sectionHome)
  const liveSections = useMemo(() => sections.filter((s) => !s.deleted_at), [sections])
  const viewMode = useProjectViewMode(projectId)
  const collapsedSections = useCollapsedSections(sectionHome)
  // Custom fields (custom-fields): the list's columns layout, offered on wide
  // screens when the project defines fields; below 768 px rows show badges.
  // Inherited fields are columns too (inherited-custom-fields).
  const fieldsOf = useApplicableFields()
  const projectFieldDefs = useMemo(() => fieldsOf(projectId), [projectId, fieldsOf])
  const wideScreen = useMediaQuery(DESKTOP_HEADER_QUERY)
  const columnsPref = useListColumnsPref(projectId)
  const offerColumns = !!projectId && viewMode === 'list' && wideScreen && projectFieldDefs.length > 0
  const sectionMap = useMemo(() => new Map(sections.map((s) => [s.id, s])), [sections])
  return {
    sections, liveSections, viewMode, collapsedSections, projectFieldDefs, columnsPref, offerColumns, sectionMap,
    fieldColumns: offerColumns && columnsPref,
    // A phone, where Columns can't show: the sums as a line (#3791).
    fieldTotals: !!projectId && viewMode === 'list' && !wideScreen && projectFieldDefs.some((d) => d.type === 'number'),
    board: !!projectId && viewMode === 'board',
    timeline: !!projectId && viewMode === 'timeline',
  }
}

/**
 * The project's layout and personal prefs, and Include sub-projects (project-include-subprojects): offered on a
 * project's List with sub-projects (D1); while on, the list's scope holds every sub-project at any depth (D2), their
 * rows name their project and the sub-project rows offer no arrow (D3). Board and Timeline keep their own.
 */
function useIncludeSubProjects(route: ListRoute, projects: readonly Project[], sectionHome: string | null) {
  const projectId = route.view === 'project' ? route.id : null
  const layout = useProjectLayout(projectId, sectionHome)
  const prefsRow = useProjectPrefsRow(projectId)
  const ids = useMemo(() => {
    const node = projectId ? buildProjectTree(projects).nodes.get(projectId) : undefined
    const out: string[] = []
    const walk = (n: ProjectNode) => { for (const c of n.children) { out.push(c.id); walk(c) } }
    if (node) walk(node)
    return out.join(',')
  }, [projectId, projects])
  const offered = layout.viewMode === 'list' && ids !== ''
  const on = offered && prefsRow?.sub_projects === true
  const scope = useMemo<ListRoute>(() => (on && route.view === 'project' ? { ...route, subProjects: ids.split(',') } : route), [on, route, ids])
  // The view's tasks are worked out again when the subtree changes.
  return { layout, prefsRow, offered, on, scope, listId: (projectId ?? ('id' in route ? route.id : '')) + (on ? `+${ids}` : '') }
}

/** A project's options without Include sub-projects, where the panel does not offer it. */
function withoutSubProjects(d: ListDisplay | undefined): ListDisplay | undefined {
  if (!d || d.subProjects === undefined) return d
  const { subProjects: _off, ...rest } = d
  return rest
}

/** The same display object while its options are the same, so the groups are not worked out again. */
function useStableDisplay(d: ListDisplay | undefined): ListDisplay | undefined {
  const { groupBy, sortBy, sortDir, rowLayout, subtasks, laterInFull, showCompleted, completedInPlace, hidden, subProjects, undatedFirst, hideEmptySections } = d ?? {}
  // Show on rows (#2263) compared by value: a new array with the same properties keeps the object.
  const hiddenKey = hidden?.join() ?? null
  return useMemo(() => (groupBy && sortBy && sortDir && rowLayout
    ? { groupBy, sortBy, sortDir, rowLayout, ...(subtasks !== undefined ? { subtasks } : {}), ...(laterInFull !== undefined ? { laterInFull } : {}), ...(showCompleted !== undefined ? { showCompleted } : {}), ...(completedInPlace !== undefined ? { completedInPlace } : {}),
      ...(subProjects !== undefined ? { subProjects } : {}), ...(undatedFirst !== undefined ? { undatedFirst } : {}), ...(hideEmptySections !== undefined ? { hideEmptySections } : {}),
      ...(hiddenKey !== null ? { hidden: hiddenKey ? (hiddenKey.split(',') as RowProperty[]) : [] } : {}) }
    : undefined), [groupBy, sortBy, sortDir, rowLayout, subtasks, laterInFull, showCompleted, completedInPlace, subProjects, undatedFirst, hideEmptySections, hiddenKey])
}

const NO_HABITS: Map<string, HabitStats> = new Map()

/**
 * A project's groups with its empty sections hidden while Empty sections is Hide and the list is
 * grouped by section (hide-empty-sections); `projectId` null where it does not apply. A section
 * created since the person opened the list stays shown, so it does not vanish as it is made.
 */
function useEmptySections(groups: ListGroup[], projectId: string | null, display: ListDisplay | undefined, collapsed: ReadonlySet<string>, done: ReadonlyMap<string, readonly Task[]>): ListGroup[] {
  const [entered, setEntered] = useState(() => ({ id: projectId, at: Date.now() }))
  useEffect(() => { if (entered.id !== projectId) setEntered({ id: projectId, at: Date.now() }) }, [entered.id, projectId])
  const on = !!projectId && !!display?.hideEmptySections && display.groupBy === 'section'
  const open = !!projectId && collapsed.has(emptySectionsOpenKey(projectId))
  const at = entered.at
  return useMemo(() => (on && projectId ? hideEmptySections(groups, { projectId, open, done, keep: (s) => s.created_at >= at }) : groups), [on, projectId, groups, open, done, at])
}

/** Whether a row shows its date words: not under a heading that already names its day. */
function dateShownOf(rows: readonly ListGroup['rows'][number][], timeColumn: boolean) {
  const implied = new Map(rows.filter((r) => r.implied?.date).map((r) => [r.task.id, r.implied!.date!]))
  return (task: Pick<Task, 'id' | 'due' | 'start' | 'sector' | 'evening' | 'day_part'>) => {
    const day = implied.get(task.id)
    if (!day || !task.due || task.due.tz || task.start || task.evening || task.day_part) return true
    return localDueOf(task.due).date !== day || (!!task.due.time && !timeColumn)
  }
}

/**
 * A project board's columns: by section, by request status on a desk (desk-forms D2) or by
 * assignee on a project shared with others (board-by-assignee), as chosen on this device.
 */
function useBoardColumns(projectId: string | null, desk: boolean, memberMap: Map<string, Membership>, buckets: SectionBucket[] | null, collapsed: readonly string[], done: Task[] | null, order: Parameters<typeof useCompletedGroup>[5]) {
  const people = useMemo(() => (projectId ? boardPeople(projectId, memberMap) : []), [projectId, memberMap])
  const columnChoices = useMemo(() => boardColumnChoices(desk, people.length > 1), [desk, people.length])
  const columnsBy = useBoardColumnsBy(projectId, columnChoices)
  const columns = useMemo(() => (columnsBy === 'status' ? requestColumns(buckets, collapsed, done)
    : columnsBy === 'assignee' ? assigneeColumns(buckets, people, done, collapsed)
    : boardColumns(buckets, collapsed, done)), [columnsBy, buckets, people, collapsed, done])
  // The cards follow the page's Order by (board-order-by D1).
  const { display, projects, fields, score, fieldPlacement } = order
  const ordered = useMemo(() => orderColumns(columns, display, { projects, fields, score, fieldPlacement }), [columns, display, projects, fields, score, fieldPlacement])
  return { columns: ordered, columnChoices, columnsBy }
}

/** The time column (rows-v2 D2) of the list's rows; none for a board (null). A deadline shown as a date, or hidden, is never in the column, so it reserves none (#2718). */
function useTimeColumn(rowTasks: readonly Task[] | null, slotStart: ReturnType<typeof useSlotStart>, display: ListDisplay | undefined): boolean {
  const deadlinesInColumn = !useDeadlineDates() && !display?.hidden?.includes('deadline')
  return useMemo(() => !!rowTasks && hasTimeColumn(rowTasks, (x) => slotStart?.(x) != null, deadlinesInColumn), [rowTasks, slotStart, deadlinesInColumn])
}


/** The page whose display options a list reads (list-display-options, builtin-view-options); null on Completed. */
function displayScopeOf(route: ListRoute): DisplayScope | null {
  if (route.view === 'completed') return null
  return route.view === 'project' || route.view === 'label' ? { kind: route.view, id: route.id } : { kind: route.view }
}

/** The completed tasks of a list other than a project's: the ones it would hold if they were open (completed-everywhere D4). */
function useViewCompleted(shown: boolean, tasks: Task[], scope: ListScope, projects: readonly Project[], today: string, userId: string | undefined, othersShown: boolean, zone: string): Map<string, Task[]> {
  const derived = useRef(new Derived<Task[], [ListScope, readonly Project[], string, string | undefined, boolean, string]>(completedForView, patchCompletedForView)).current
  const done = shown ? derived.get(tasks, scope, projects, today, userId, othersShown, zone) : NO_TASKS
  return useMemo(() => new Map([['', done]]), [done])
}

/**
 * The options the Display options panel offers. A project's completed choice may still be this device's own;
 * a reusable list always shows its ticked items, so it offers none (completed-everywhere D3).
 */
function useOfferedDisplay(all: ListDisplay | undefined, subProjects: boolean, projectId: string | null, reusable: boolean, completed: ProjectCompleted | undefined, board: boolean): ListDisplay | undefined {
  return useMemo(() => {
    const display = subProjects ? all : withoutSubProjects(all)
    if (!display || !projectId) return display
    const { showCompleted: _shown, completedInPlace: _place, hideEmptySections: hideEmpty, ...others } = display
    // Empty sections: a List grouped by section, a reusable list's too (hide-empty-sections); never the board.
    const rest = !board && hideEmpty !== undefined && display.groupBy === 'section' ? { ...others, hideEmptySections: hideEmpty } : others
    return reusable || !completed ? rest : { ...rest, showCompleted: board ? completed.board : completed.list, completedInPlace: completed.inPlace }
  }, [all, subProjects, projectId, reusable, completed, board])
}

/**
 * A list's Completed group: its tasks in the list's Order by, newest first under manual order (completed-follows-order)
 * and where the order is fixed or per day (`display` undefined), narrowed by the list's filters like the open ones,
 * and its rows with completed subtasks under their completed parent (completed-subtasks-nested).
 */
function useCompletedGroup(shown: boolean, doneBySection: Map<string, Task[]>, keep: ((task: Task) => boolean) | null, taskMap: ReadonlyMap<string, Task>, collapsed: ReadonlySet<string>, order: { display: ListDisplay | undefined; projects: readonly Project[]; fields: readonly FieldDef[]; score: ((task: Task) => number | null) | undefined; fieldPlacement: FieldPlacement }) {
  const { display, projects, fields, score, fieldPlacement } = order
  const completedTasks = useMemo(() => {
    if (!shown) return NO_TASKS
    const done = completedInOrder(doneBySection, display, { projects, fields, score, fieldPlacement })
    return keep ? done.filter(keep) : done
  }, [shown, doneBySection, keep, display, projects, fields, score, fieldPlacement])
  const completedTree = useMemo(() => completedRows(completedTasks, taskMap, collapsed), [completedTasks, taskMap, collapsed])
  return { completedTasks, completedTree }
}

export function useListModel(route: ListRoute, userId?: string) {
  const allFieldDefs = useFieldDefs()
  const fieldPlacement = useFieldPlacement()
  const dt = useDateTimeFormat()
  // Re-read every minute: Today, Upcoming and the Logbook roll over at midnight.
  const today = useToday()
  // Zoned dues (absolute-datetimes) are grouped in the viewer zone; re-group when it changes.
  const zone = useViewerZone()
  const projects = useLiveProjects()
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])
  const treeView = route.view === 'project' || route.view === 'inbox'
  const labels = useAllLabels()
  // Cached memberships (project-sharing): viewers get a read-only project, also offline.
  const memberships = useMemberships()
  const memberMap = useMemo(() => new Map(memberships.map((m) => [m.projectId, m])), [memberships])
  const isReadOnly = useCallback((tk: Task | undefined) => !!tk && roleOf(tk.project_id, memberMap) === 'viewer', [memberMap])
  const labelMap = useMemo(() => new Map(labels.map((l) => [l.id, l])), [labels])
  const projectId = route.view === 'project' ? route.id : null
  // Where the list's sections live: the project, '' for the Inbox (inbox-sections D2), none elsewhere.
  const sectionHome = projectId ?? (route.view === 'inbox' ? INBOX_HOME : null)

  // Every live task once; views, breadcrumbs and progress badges derive from this set,
  // so a remote op that lands in IndexedDB updates all of them without a reload. The
  // snapshot is shared with the sidebar and the panel (large-list-performance D2).
  const liveTasks = useLiveTasks()
  const allTasks = liveTasks ?? NO_TASKS
  // Each worked out from the rows a write changed, once per snapshot (incremental-list-updates D2).
  const taskMap = taskIndexOf(allTasks)
  const progress = liveProgress(allTasks)
  const blocked = liveBlocked(allTasks)
  // Steps waiting in sequence (project-flow-modes): dimmed rows, and Today folds them with the blocked ones.
  const flow = useFlowView(allTasks, today, taskMap)
  const held = useMemo(() => flow.held(blocked), [flow, blocked])
  // Streaks of habits (OpenSpec habits D5): once per list, from the rows it holds.
  const habitsOf = useRef(new Derived<Map<string, HabitStats>, [string]>(habitStatsMap, patchHabitStats)).current
  // Off means off (habits-home D2): no streak chip while Habits is not on.
  const habitsOn = useHabitsEnabled()
  const allHabits = habitsOf.get(allTasks, today)
  const habits = habitsOn ? allHabits : NO_HABITS

  const filter = useDurationFilter(route)
  const { duration, filterKey } = filter
  // Upcoming's Start with Today (upcoming-start-with-today D1): the account's synced choice.
  const accountPrefs = useUserPrefsRow()
  const upcomingToday = route.view === 'upcoming' && upcomingStartsWithToday(accountPrefs)
  // Show tasks assigned to others (others-tasks-toggle D2): the personal lists list them too.
  const othersShown = othersTasksShown(accountPrefs)
  const { layout, prefsRow, offered: subProjectsOffered, on: withSubProjects, scope, listId } = useIncludeSubProjects(route, projects, sectionHome)
  // A view's tasks follow the rows a write changed (incremental-list-updates D2); a zone change re-groups zoned dues (absolute-datetimes).
  const viewOf = useRef(new Derived<Task[], [string, string, readonly Project[], string, string, string | undefined, boolean, boolean]>(
    (tasks, _view, _id, projects, today, _zone, userId, upcomingToday, othersShown) => tasksForView(routeRef.current, tasks, projects, today, userId, upcomingToday, othersShown),
    (prev, changes, tasks, _view, _id, projects, today, _zone, userId, upcomingToday, othersShown) => patchViewTasks(prev, changes, routeRef.current, projects, today,
      viewPatchContext(tasks), userId, upcomingToday, othersShown),
  )).current
  const routeRef = useRef<ListScope>(scope)
  routeRef.current = scope
  const viewTasks = viewOf.get(allTasks, route.view, listId, projects, today, startTimeHolds(accountPrefs) ? `${zone}|hold` : zone /* Hide until start time (#3195) changes Today's tasks */, userId, upcomingToday, othersShown)
  // The last day Upcoming lists, before its filters, so calendar events stay when a filter hides the tasks.
  // viewTasks already recomputes when the zone changes, so this follows it.
  const upcomingThrough = useMemo(() => {
    if (route.view !== 'upcoming') return null
    let last: string | null = null
    for (const task of viewTasks) {
      const date = upcomingDate(task, today)
      if (date && date > today && (last === null || date > last)) last = date
    }
    return last
  }, [route.view, viewTasks, today])
  // Upcoming's query filter (calendar-clarity D4), each project's (project-query-filter D1), the Inbox's and Today's
  // (quick-filters D4), under the duration filter; per device, on local rows, before sections and board columns.
  const queryKey = route.view === 'upcoming' ? UPCOMING_FILTER_KEY : route.view === 'project' ? projectFilterKey(route.id)
    : route.view === 'inbox' ? INBOX_FILTER_KEY : route.view === 'today' ? TODAY_FILTER_KEY : null
  const queryFilter = useQueryFilter(queryKey ?? UPCOMING_FILTER_KEY, allTasks)
  const queryTest = queryKey ? queryFilter.test : null
  // While Habits is on, Today's habits are in its strip, not among its rows (habits-home D3).
  const todayHabits = habitsOn && route.view === 'today'
  // The duration and query filters, also inside a project's open sub-projects (subproject-inline D3).
  const keep = useMemo(() => {
    const byDuration = duration && filterKey ? durationPredicate(duration) : null
    return byDuration || queryTest ? (task: Task) => (!byDuration || byDuration(task)) && (!queryTest || queryTest(task)) : null
  }, [duration, filterKey, queryTest])
  // A task scheduled while the Inbox is on screen keeps its row until the user leaves (inbox-scheduled-held D2).
  const inbox = route.view === 'inbox'
  const listed = useInboxHeld(inbox, viewTasks, allTasks, taskMap)
  const tasks = useMemo(() => {
    const own = todayHabits ? listed.filter((x) => !x.habit) : listed
    return keep ? own.filter(keep) : own
  }, [listed, keep, todayHabits])

  // Completed renders a page of the logbook at a time; a new route starts again.
  const [logbookLimit, setLogbookLimit] = useState(LOGBOOK_PAGE)
  // Its own display options and search (completed-view-review): narrowed, then paged.
  const completedDisplay = useCompletedDisplay()
  const [completedQuery, setCompletedQuery] = useState('')
  useResetOnChange([route.view], () => { setLogbookLimit(LOGBOOK_PAGE); setCompletedQuery('') })
  const logbook = useMemo(() => (route.view === 'completed' ? logbookGroups(filterCompleted(tasks, completedDisplay, completedQuery), logbookLimit, completedDisplay.groupBy, completedDisplay.order, dt.resolved) : null), [route.view, tasks, logbookLimit, completedDisplay, completedQuery, dt.resolved])

  const { collapsed, toggleCollapsed } = useCollapsedRows()
  const { board, sections, liveSections, collapsedSections } = layout

  // Project lists keep deferred and parked tasks apart from the active ones, each with its
  // subtasks (subtasks-follow-later): in a folded Later inside their own section when the list
  // is grouped by section (later-in-section), else in a Later group at the end (someday-and-evening D2);
  // the board keeps every card in its column.
  // The split, the tree and the section buckets follow the rows a write changed (incremental-list-updates D2).
  const partsOf = useRef(new Derived<TreeParts, [boolean, boolean, string, string | null, Section[], boolean]>(treeParts,
    (prev, changes, tasks) => patchTreeParts(prev, changes, (id) => taskHasChildren(tasks, id)))).current
  const projectCompleted = useProjectCompleted(projectId)
  const reusable = !!projectId && isReusable(projectMap.get(projectId))
  const inPlace = !!projectCompleted?.list && projectCompleted.inPlace && !!projectId && !reusable && !board && !layout.timeline
  const treeTasks = useCompletedInPlace(projectId, inPlace, tasks, allTasks, keep)
  const { split, tree, buckets } = partsOf.get(treeTasks, treeView, board, today, sectionHome, sections, inbox)
  const laterTasks = split?.later ?? NO_TASKS
  // Sections with only completed tasks keep a header with "n completed" and Show
  // (task-list-presentation "Empty groups").
  const doneOf = useRef(new Derived<Map<string, Task[]>, [string | null, Map<string, Section>]>(completedBySection, patchCompletedBySection)).current
  const doneBySection = inPlace ? NO_DONE : doneOf.get(allTasks, projectId, layout.sectionMap)
  // One closed Completed group ends the list unless hidden (completed-everywhere D2), always in a reusable list (reusable-lists D7).
  const showProjectCompleted = !!projectId && (projectCompleted?.list || reusable) && !board && !layout.timeline && !inPlace
  // The board shows them in a Completed column at its end (board-completed-column), not in a reusable list.
  const boardDone = useMemo(() => (board && !!projectId && projectCompleted?.board && !reusable ? completedNewestFirst(doneBySection) : null), [board, projectId, projectCompleted?.board, reusable, doneBySection])

  // A project's, label's or built-in view's display options (list-display-options, builtin-view-options): personal and synced.
  const labelRow = route.view === 'label' ? labelMap.get(route.id) : undefined
  const displayScope = useMemo(() => displayScopeOf(route), [route])
  const account = useAccountRowLayout()
  const displayOf = (scope: DisplayScope | null) => (scope ? listDisplayOf(scope.kind, scope.kind === 'project' ? prefsRow : scope.kind === 'label' ? labelRow : accountPrefs, account) : undefined)
  const display = useStableDisplay(displayOf(displayScope))
  const showViewCompleted = !!displayScope && !projectId && route.view !== 'today' && !!display?.showCompleted
  const viewDone = useViewCompleted(showViewCompleted, allTasks, route, projects, today, userId, othersShown, zone)
  const showCompleted = showProjectCompleted || showViewCompleted
  const sortFields = route.view === 'project' ? layout.projectFieldDefs : allFieldDefs
  // The urgency order (urgency-sort D4): scores follow every write and sync, worked out only while it is chosen.
  const scorer = useUrgencyOf(allTasks, today, zone)
  const urgency = display?.sortBy === 'urgency' ? scorer : null
  const score = useMemo(() => (urgency ? scoreOf(urgency) : undefined), [urgency])
  const { columns, columnChoices, columnsBy } = useBoardColumns(board ? projectId : null, !!projectMap.get(projectId ?? '')?.desk, memberMap, buckets, collapsedSections, boardDone, { display, projects, fields: sortFields, score, fieldPlacement })
  // Upcoming's Today groups follow Today's own options (builtin-view-options D4).
  const todayDisplay = useStableDisplay(upcomingToday ? displayOf({ kind: 'today' }) : undefined)
  const todayContextFilter = useMemo(() => {
    const byDuration = duration && filterKey ? durationPredicate(duration) : null
    return { me: othersShown ? null : userId ?? null, matches: (task: Task) => (!todayHabits || !task.habit) && (!byDuration || byDuration(task)) && (!queryTest || queryTest(task)) }
  }, [userId, othersShown, todayHabits, duration, filterKey, queryTest])
  // Nest subtasks (D5, nest-subtasks-more-views): the rows are a tree, with the collapse toggle and Left and Right.
  const nested = !!(display?.subtasks || todayDisplay?.subtasks)
  // The header's display button and the switch to manual order; a project's board and timeline have their own layout.
  // Today and Upcoming share one day order (day-manual-order D1); Reset on Today clears it.
  const todayOrder = route.view === 'today' || route.view === 'upcoming' ? accountPrefs?.today_manual_order : undefined
  const todayChanged = route.view === 'today' && !!todayOrder?.length
  // The viewer and the people of their shared projects: Today grouped by assignee (group-by-assignee).
  const directory = useMemo(() => ({ me: userId ?? null, members: membersFrom(memberships) }), [userId, memberships])
  const offered = useOfferedDisplay(display, subProjectsOffered, projectId, reusable, projectCompleted, board)
  const listDisplay = useListDisplay(offered, displayScope, !projectId || layout.viewMode === 'list', sortFields, account, todayChanged, otherPeople(directory), board)
  const savedOrder = route.view === 'label' ? labelRow?.manual_order : todayOrder
  const manualOrder = useMemo(() => route.view === 'label' || savedOrder ? orderRank(savedOrder) : undefined, [route.view, savedOrder])
  const { completedTasks, completedTree } = useCompletedGroup(showProjectCompleted || showViewCompleted, projectId ? doneBySection : viewDone, keep, taskMap, collapsed, { display: route.view === 'upcoming' || (displayScope && DISPLAY_KINDS[displayScope.kind].fixed) ? undefined : display, projects, fields: sortFields, score, fieldPlacement })

  // Today grouped by part of the day (day-parts D3), and a day's due order by part (day-manual-order D4): the account's synced choice.
  const dayParts = dayPartsOn(accountPrefs)
  // Today's closed list (today-closed-list): slots from the whole of Today, before the duration filter;
  // Upcoming's Start with Today fills them from the same Today tasks (upcoming-start-with-today D3);
  // a task assigned to someone else never takes a slot (others-tasks-toggle D2).
  const todayTasks = useMemo(() => (upcomingToday || othersShown
    ? viewTasks.filter((x) => (!upcomingToday || inToday(x, today)) && !assignedToSomeoneElse(x, userId)) : viewTasks), [upcomingToday, othersShown, viewTasks, today, userId])
  const closed = useClosedList(route.view === 'today' || upcomingToday, todayTasks, allTasks, today, flow, blocked)
  // The waiting tasks' times are read against the minute (today-waiting-time-passed D3).
  const waitingNow = useWaitingNow(closed.fill.waiting.length > 0)
  const closedList = useMemo(() => {
    if (!closed.fill.limit) return undefined
    const shown = new Set(tasks.map((x) => x.id))
    return { limit: closed.fill.limit, waiting: closed.fill.waiting.filter((id) => shown.has(id)).map((id) => taskMap.get(id)!).filter(Boolean), now: waitingNow }
  }, [closed.fill, tasks, taskMap, waitingNow])
  // Done today stays Today's own: Upcoming looks ahead (upcoming-start-with-today D3).
  // A habit done today stays a filled chip in the strip, so it is not listed again (habits-home D3).
  const doneToday = useMemo(() => {
    const done = route.view === 'today' ? closed.doneToday ?? undefined : undefined
    return done && todayHabits ? doneGroup(done.filter((x) => !(x.series_id && taskMap.get(x.series_id)?.habit)), accountPrefs) ?? undefined : done
  }, [route.view, closed.doneToday, todayHabits, taskMap, accountPrefs])
  // Today's focus (fewer-destinations D5): the tasks pinned with `f` or a task's menu, first on Today, in their order.
  const review = useReviewRow()
  const focus = useMemo(() => {
    if (route.view !== 'today') return undefined
    const open = focusTasks(review, today, allTasks, taskMap)
    // In Bento the slot order (bento-daily-check D6): Frog Large first, Summit Medium first.
    const list = readFocusStyle(accountPrefs) === 'bento' ? bentoList(readBento(review, today, open), readBentoOrder(accountPrefs)) : open
    return list.length ? list : undefined
  }, [route.view, review, today, taskMap, allTasks, accountPrefs])
  const picked = useTodayView(route.view === 'today', allTasks, today) // A saved view Today also shows (today-also-shows), under the focus.
  // A write keeps every group and row it did not change (list-rendering-at-scale D6).
  // The project shows its Sub-projects group: its own tasks take a Tasks group (subprojects-above-tasks); in the list layout its
  // sub-projects open in place, without an arrow under a grouping or the columns layout (subproject-inline D1, D6).
  const grouped = !!display?.groupBy && !['section', 'none', 'project', 'day'].includes(display.groupBy)
  const sub = useSubProjectList(projectId, !board, !layout.timeline && !grouped && !layout.fieldColumns && !withSubProjects, allTasks, projects, collapsed, keep, inPlace)
  const subProjects = sub.has
  const keptGroups = useRef<ListGroup[] | null>(null)
  const slotStart = useSlotStart() // Today and Upcoming sort a slotted task at its slot's start (slot-list-order D1); other lists ignore it.
  const groups = useMemo<ListGroup[]>(() => (keptGroups.current = keepGroups(keptGroups.current, listGroups({
    view: route.view, tasks, laterTasks, projectId, timeline: layout.timeline, tree, subProjects, today, resolved: dt.resolved, collapsed, blocked: held, taskMap,
    projects, projectMap, fields: sortFields, fieldPlacement, score, board, columns, buckets, sectionCount: liveSections.length, collapsedSections, logbook, display, labels, people: directory, manualOrder, dayParts, closedList, doneToday, focus, picked,
    upcomingToday, todayDisplay, todayContextFilter, subProjectList: sub.list, slotStart,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- zone: a zone change re-groups zoned dues (absolute-datetimes)
  }))), [dt.resolved, fieldPlacement, tree, subProjects, tasks, laterTasks, projectId, layout.timeline, route.view, today, zone, collapsed, held, taskMap, projects, projectMap, score, board, columns, buckets, liveSections, collapsedSections, logbook, display, labels, directory, manualOrder, dayParts, closedList, doneToday, focus, picked, upcomingToday, todayDisplay, todayContextFilter, sub.list, slotStart])
  // Upcoming's projected occurrences (series-occurrences D4): off by default, per device; never rows. A project's empty sections hidden (hide-empty-sections).
  const projectedGroups = useUpcomingGroups(route.view === 'upcoming', useEmptySections(groups, route.view === 'project' && !board && !layout.timeline ? projectId : null, display, collapsed, showCompleted ? NO_DONE : doneBySection), { allTasks, projects, today, zone, duration: filterKey ? duration : null, queryTest, resolved: dt.resolved })
  const rows = useMemo(() => groups.flatMap((g) => g.rows), [groups])
  // Context and Done today are visible without becoming members of the open list.
  // An open sub-project's rows are not the project's own (subproject-inline).
  const ownRows = useMemo(() => route.view === 'today'
    ? groups.filter((g) => g.key !== 'done').flatMap((g) => g.rows.filter((r) => !r.contextual)) : sub.list ? groups.filter((g) => !g.subProject).flatMap((g) => g.rows) : rows, [route.view, groups, rows, sub.list])
  const siblingPos = useMemo(() => siblingPositions(groups), [groups])
  // The time column (rows-v2 D2): one fact of the whole list, from its visible rows; cards have none.
  // A task a calendar slot holds shows the slot's start there (calendar-slots D8).
  const rowTasks = useMemo(() => rows.map((r) => r.task), [rows])
  const timeColumn = useTimeColumn(board ? null : rowTasks, slotStart, display)
  // The property column's slots no row uses (sidebar-brand-and-row-grid D2): one fact of the whole list, an open Completed group included.
  // A row under a heading that names its day shows no date words (Upcoming's days): its date slot stays empty.
  const dateShown = useMemo(() => dateShownOf(rows, timeColumn), [rows, timeColumn])
  // A task's first link holds the trailing group when it has no origin (row-link).
  const links = useRowLinks()
  const completedKey = completedOpenKey(route.view, 'id' in route ? route.id : undefined)
  const completedOpen = collapsed.has(completedKey)
  const slotTasks = useMemo(() => (completedOpen ? [...rowTasks, ...completedTasks] : rowTasks), [completedOpen, rowTasks, completedTasks])
  const slotsOff = useUnusedSlots(board ? undefined : slotTasks, { omitLabel: route.view === 'label' ? route.id : undefined, dateShown, links })

  // A place's list (task-locations): undefined while loading, null when it does not exist.
  const placeId = route.view === 'place' ? route.id : null
  const currentPlace = usePlace(placeId)

  return {
    /** The tasks are read: until then the list shows nothing rather than filling in stages. */
    // Not before the list's stored filter is read: until then it lets no task through, and the
    // list would show its empty state for a frame ("Inbox zero" under "5 to sort").
    loaded: liveTasks !== undefined && !(queryKey && queryFilter.loading) && (!projectId || projectCompleted !== undefined),
    dt, today, zone, projects, projectMap, labels, labelMap, memberMap, isReadOnly, treeView, projectId,
    currentProject: route.view === 'project' ? projectMap.get(route.id) : undefined,
    currentLabel: route.view === 'label' ? labelMap.get(route.id) : undefined,
    currentPlace,
    projectReadOnly: route.view === 'project' && roleOf(route.id, memberMap) === 'viewer',
    projectEditable: !!projectId && canEditTasks(roleOf(projectId, memberMap)),
    // The Inbox is the person's own: its sections are always theirs to change (inbox-sections D2).
    sectionHome, sectionsEditable: route.view === 'inbox' || (!!projectId && canEditTasks(roleOf(projectId, memberMap))),
    withSubProjects,
    allTasks, taskMap, progress, blocked, flow, habits, ...filter, logbook, logbookLimit, setLogbookLimit, completedDisplay, completedQuery, setCompletedQuery, rowHidden: route.view === 'completed' ? completedDisplay.hidden : display?.hidden, // Show on rows; Completed's own (completed-view-options D1)
    collapsed, toggleCollapsed, ...layout, tree, columns, columnChoices, columnsBy, groups: projectedGroups, rows, ownRows, siblingPos, timeColumn, slotsOff, doneBySection,
    showCompleted, completedTasks, completedTree, completedOpen, completedKey, display, displayScope, listDisplay, urgency, nested, dayParts, closed, upcomingToday, upcomingThrough,
    queryFilter: queryKey ? queryFilter : null,
    /** Habits is on and this is Today (habits-home D3): the strip lists its habits. Today's tiles show on this device (phone-today-tiles-option D1). */
    todayHabits, tilesShown: listDisplay.tilesShown,
  }
}
