// The list body (OpenSpec change web-component-structure): rows, the grouped list
// with its headers and section groups, and the logbook's "Show more". The board and
// the timeline have their own bodies (BoardView, TimelineView).
import { type CSSProperties, Fragment, isValidElement, Suspense, type ReactElement, type ReactNode, use, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { lazy } from '../../lib/lazy'
import { t, useLanguageVersion } from '../../lib/i18n'
import { BLOCKED_OPEN_KEY, EMPTY_SECTIONS, flatRow, SUB_PROJECTS, subProjectLead, type ListGroup, type ListRow as Row } from '../../lib/listGroups'
import type { DropAt } from '../listDrop'
import { peopleNames } from '../../lib/sharing'
import { taskPeople } from '../../lib/people'
import type { Progress } from '../../lib/subtasks'
import type { HabitStats } from '../../lib/habits'
import type { RowLayout } from '../../lib/rowLayout'
import type { FieldDef, Label, Membership, Project, RowProperty, Task } from '../../lib/types'
import { Button, DESKTOP_HEADER_QUERY, Icon, GroupBarContext, ListGroupHeader, useMediaQuery, type HueName } from '../../ui'

// Upcoming's projected rows load with their switch (series-occurrences D4).
const ProjectedGroupRows = lazy(() => import('./ProjectedGroupRows'))
import { logWinRequest } from '../signals'
import { sectionTarget, type BoardColumn } from '../boardShared'
import { requestQuickAddSheet } from '../QuickAddSheet'
import { groupKey } from '../collapsedGroups'
import { groupFold, summaryOpenKey } from './groupFold'
import { FieldColumnsRow, FieldColumnsTable, FieldColumnsTotalRow, FieldTotalsLine } from '../FieldColumns'
import { SectionHeader, SectionQuickAdd } from '../Sections'
import { SubProjectsGroup } from '../SubProjects'
import { taskDrop } from '../taskDrop'
import { departures$, ghostMemory, isGhost, listCommitted, markGhost, registerList, withGhosts } from '../motion'
import type { FlowView } from '../../lib/useFlow'
import { TaskListRow, SubtaskInput, SubtaskAddLine, type RowActions } from './TaskListRow'
import type { BelowLine } from './belowLine'
import { WaitingSoonList } from './WaitingSoon'
import type { ListRoute } from './useListModel'
import { useFullTitles } from '../../lib/fullTitles'
import { BLOCK_ROWS, BLOCKS_FROM, blockOf, rowBlocks, type RowBlock } from './rowBlocks'
import { RowBlockContext } from './rowBlockContext'
import { mapTaskGroups } from './taskGroupSeparators'
import { keysBetween } from '../../lib/taskDelta'

/** The "Add task below" line (add-below): loaded when it first opens. */
const SiblingInput = lazy(() => import('./SiblingInput'))

export interface RowContext {
  /** Touch rows follow a swipe (phone-v2 D3): coarse pointer, nothing ticked, not select mode. */
  swipe?: boolean
  view: ListRoute['view']
  /** The open label's id in a label's view: its own chip is left out of Calm rows (calm-rows D3). */
  labelId?: string
  /** A project's List with Include sub-projects on (project-include-subprojects D2): rows of its sub-projects show their project. */
  withSubProjectsOf?: string
  userId?: string
  projectMap: Map<string, Project>
  labelMap: Map<string, Label>
  memberMap: Map<string, Membership>
  selectedId: string | null
  progress: Map<string, Progress>
  blocked: Map<string, number>
  /** Steps waiting in sequence (project-flow-modes). */
  flow?: FlowView
  habits: Map<string, HabitStats>
  isReadOnly: (task: Task) => boolean
  board: boolean
  manual: boolean
  /** The list has its own order (a label page, view-manual-order): every row can be picked up to place it. */
  ownOrder?: boolean
  /** Today and Upcoming (day-manual-order D2): the rows of the day order, which take a drop line and can be placed, also by a viewer. */
  dayOrderIds?: ReadonlySet<string>
  treeView: boolean
  dropAt: DropAt | null
  draggingId: string | null
  ticked: ReadonlySet<string>
  showCheckbox: boolean
  /** Touch Select mode is on: a plain tap on a row ticks it. */
  selectMode?: boolean
  fieldColumns: boolean
  projectFieldDefs: FieldDef[]
  siblingPos: Map<string, { pos: number; size: number }>
  /** The list shows the time column (rows-v2 D2). */
  timeColumn: boolean
  /** The property column's slots no row of the list uses (sidebar-brand-and-row-grid D2). */
  slotsOff?: string
  /** A project's or label's own row layout (row-layouts); absent follows the account's. */
  rowLayout?: RowLayout
  /** Show on rows (GitHub issue #2263): the properties the page's display options leave out. */
  hidden?: readonly RowProperty[]
  actions: RowActions
  addingUnder: string | null
  /** The open "Add task below" line (add-below): its row, its depth and the row it follows (the last of the row's subtree). */
  addingBelow?: BelowLine | null
  /** A task the open "Add task below" line added: the line moves under it. */
  onAddedBelow?: (anchor: string, id: string) => void
  onCloseSubtask: () => void
  /** The parent whose list "Add a subtask" line is open (quick-subtask-add "Add-subtask line in lists"): one at a time. */
  subtaskAddOpen: string | null
  /** Opens a list "Add a subtask" line for the parent, closing the row's other add lines. */
  openSubtaskAdd: (id: string) => void
  /** Each marked parent's ending row (quick-subtask-add): which row draws its line. */
  subtaskAddEnds: ReadonlyMap<string, string>
  /** The row being edited in place, and its editor (inline-task-editing). */
  inlineId?: string | null
  swipeEditTitle?: boolean
  /** The list edits rows in place, so a row reveals Edit (row-edit-action D1). */
  editInPlace?: boolean
  renderInline?: (task: Task) => ReactNode
  /** The one row whose details are shown under it (row-expand D4). */
  expandedId?: string | null
  /** A board card's leading edge under Colour by (calendar-clarity); absent with Colour by Project. */
  edgeOf?: (task: Task) => HueName
  /** A project board's notes preview is on (board-polish): cards show two lines of their notes. */
  cardNotes?: boolean
  /** A project board's picture covers are on (board-covers): cards show their task's cover. */
  cardCovers?: boolean
}

/**
 * A group's rows with its departing rows kept in place (motion-v2 D2); counts skip them.
 * Read here, not subscribed: a departure that starts draws only its own row (useDeparture),
 * the list draws again when its data changes (the task left), and a ghost whose departure
 * ended draws nothing (TaskListRow) until the list next draws and forgets it.
 */
export function useGhostGroups(groups: ListGroup[]): ListGroup[] {
  const memory = useRef(ghostMemory<Row>())
  return useMemo(() => {
    const departures = departures$()
    const m = memory.current
    if (departures.size === 0 && m.ghosts.size === 0) {
      m.last = new Map(groups.map((g) => [g.key, g.rows]))
      return groups
    }
    const shown = withGhosts(groups.map((g) => ({ key: g.key, items: g.rows })), (r) => r.task.id, (r) => ({ ...r, task: markGhost({ ...r.task }) }), departures, m)
    return groups.map((g) => (shown.get(g.key)!.length === g.rows.length ? g : { ...g, rows: shown.get(g.key)! }))
  }, [groups])
}

/** A board's cards with their departing cards kept in place (as useGhostGroups). */
export function useGhostColumns(columns: BoardColumn[]): BoardColumn[] {
  const memory = useRef(ghostMemory<Task>())
  return useMemo(() => {
    const departures = departures$()
    const m = memory.current
    if (departures.size === 0 && m.ghosts.size === 0) {
      m.last = new Map(columns.map((c) => [c.key, c.cards]))
      return columns
    }
    const shown = withGhosts(columns.map((c) => ({ key: c.key, items: c.cards })), (task) => task.id, (task) => ({ ...task }), departures, m)
    return columns.map((c) => (shown.get(c.key)!.length === c.cards.length ? c : { ...c, cards: shown.get(c.key)! }))
  }, [columns])
}

/**
 * The list's motion (motion-v2): its groups and board columns with departing rows kept
 * in place (D2), and the hooks a list transition needs: the list is on screen, and it
 * says when it committed, so the new snapshot shows the write (D4). A departure that
 * starts does not draw the list: the clicked row draws its own sequence (useDeparture,
 * list-rendering-at-scale D7).
 */
export function useListMotion(groups: ListGroup[], columns: BoardColumn[]) {
  const shownGroups = useGhostGroups(groups)
  const shownColumns = useGhostColumns(columns)
  useLayoutEffect(() => listCommitted())
  useLayoutEffect(() => registerList(), [])
  return { groups: shownGroups, columns: shownColumns }
}

/** Rows that count: everything but the departing ones. */
export const liveRows = (rows: Row[]): number => rows.reduce((n, r) => n + (r.contextual || isGhost(r.task) ? 0 : 1), 0)

type RenderRow = (r: Row, separator?: boolean) => ReactNode

function renderListRows(rows: readonly Row[], render: RenderRow) {
  return mapTaskGroups(rows, (r) => r.depth === 0 && !isGhost(r.task), render)
}

/** One task line (or a board card), inside the columns table when that layout is on (custom-fields). */
export function rowRenderer(c: RowContext): RenderRow {
  const tree = c.treeView && !c.board
  const line = (r: Row, groupSeparator?: boolean) => {
    // The row being edited in place is not dragged: a press in its field selects text.
    const editing = !c.board && c.inlineId === r.task.id
    // A departing row (motion-v2 D2) is a picture: no cursor, tick, drag or drop. The row
    // follows its own task's sequence (TaskListRow), so a completion draws only that row.
    const ghost = isGhost(r.task)
    return (
      <Fragment key={r.task.id}>
        <TaskListRow
          task={r.task}
          contextual={r.contextual}
          depth={r.depth}
          groupSeparator={groupSeparator}
          breadcrumb={r.breadcrumb}
          hasChildren={r.hasChildren}
          collapsed={r.collapsed}
          project={r.task.project_id ? c.projectMap.get(r.task.project_id) : undefined}
          labelMap={c.labelMap}
          assignee={peopleNames(r.task, c.memberMap, c.userId)?.names[0] ?? null}
          assigneeOthers={peopleNames(r.task, c.memberMap, c.userId)?.names.slice(1)}
          assignedToMe={!!c.userId && taskPeople(r.task)[0] === c.userId}
          showProject={(c.view !== 'project' && c.view !== 'label' && c.view !== 'inbox' && !r.implied?.project)
            || (!!c.withSubProjectsOf && r.task.project_id !== c.withSubProjectsOf && !r.implied?.project)}
          logbook={c.view === 'completed'}
          implied={r.implied}
          omitLabel={c.view === 'label' ? c.labelId : undefined}
          selected={!ghost && r.task.id === c.selectedId}
          progress={c.progress.get(r.task.id)}
          blockedBy={c.blocked.get(r.task.id)}
          waitsFor={c.flow?.waitsFor(r.task.id)}
          habit={c.habits.get(r.task.id)}
          readOnly={ghost || c.isReadOnly(r.task)}
          shape={c.board ? 'card' : 'row'}
          timeColumn={c.timeColumn}
          slotsOff={c.slotsOff}
          layout={c.rowLayout}
          hidden={c.hidden}
          draggable={!ghost && !editing && (!r.contextual || !!c.ownOrder) && ((c.view === 'label' && c.ownOrder) || !!c.dayOrderIds?.has(r.task.id) || !c.isReadOnly(r.task))}
          reorderable={!r.contextual && !ghost && c.manual && ((c.view !== 'today' && c.view !== 'upcoming') || !!c.dayOrderIds?.has(r.task.id) || (!!r.implied?.project && !c.isReadOnly(r.task)))}
          collapsible={tree}
          expandable={!c.board && !ghost}
          // No row shows its details while a drag runs, so drop zones are one-line rows (row-expand D4).
          expanded={!ghost && !c.draggingId && c.expandedId === r.task.id}
          dropIndicator={!ghost && c.dropAt?.id === r.task.id ? c.dropAt.zone : null}
          dropDepth={!ghost && c.dropAt?.id === r.task.id ? c.dropAt.depth : undefined}
          dropNote={!ghost && c.dropAt?.id === r.task.id ? c.dropAt.note : undefined}
          dragging={!ghost && c.draggingId === r.task.id}
          ticked={!ghost && c.ticked.has(r.task.id)}
          showCheckbox={c.showCheckbox}
          selectMode={c.selectMode}
          hideFieldBadges={c.fieldColumns}
          treeItem={tree}
          handlers={c.actions}
          swipe={!!c.swipe && !ghost && !editing && !c.board}
          inline={editing ? c.renderInline?.(r.task) : undefined}
          swipeEditTitle={c.swipeEditTitle && !c.draggingId}
          editInPlace={!!c.editInPlace && !c.board}
          edge={c.board ? c.edgeOf?.(r.task) : undefined}
          notes={c.board && !!c.cardNotes}
          cover={c.board && !!c.cardCovers}
        />
        {c.addingUnder === r.task.id && !c.board && (
          <li>
            <SubtaskInput parent={r.task} depth={r.depth + 1} timeColumn={c.timeColumn} onClose={c.onCloseSubtask} />
          </li>
        )}
        {/* The "Add a subtask" lines under a parent's last visible subtask (quick-subtask-add): hidden
            until the parent is the selected row (index.css); none for a
            departing row, and none while a drag runs, so drop zones stay one-line rows (row-expand D4). */}
        {tree && !ghost && !c.draggingId && r.subtaskAdds?.some((a) => !c.isReadOnly(a.task) && !a.task.completed_at) && (
          <li data-subtask-adds>
            {r.subtaskAdds.map((a) => !c.isReadOnly(a.task) && !a.task.completed_at && (
              <SubtaskAddLine key={a.task.id} parent={a.task} depth={a.depth + 1} timeColumn={c.timeColumn}
                selected={c.selectedId === a.task.id} open={c.subtaskAddOpen === a.task.id}
                onOpen={() => c.openSubtaskAdd(a.task.id)} onClose={c.onCloseSubtask} />
            ))}
          </li>
        )}
      </Fragment>
    )
  }
  // The "Add task below" line is the row's sibling with one key of its own, not part of
  // the row: as it moves under each task it adds, React moves the same field and its focus
  // instead of drawing a new one (issue 1551: iOS kept lower case for a field focused from
  // code after the Enter). The row list flattens it into place (flatRows).
  const below = (r: Row) => (c.addingBelow?.at === r.task.id && c.onAddedBelow && !c.board
    ? (
      <li key={ADD_BELOW_KEY}>
        <Suspense fallback={null}>
          <SiblingInput anchor={c.addingBelow.anchor} after={c.addingBelow.after} depth={c.addingBelow.depth} timeColumn={c.timeColumn} onAdded={c.onAddedBelow} onClose={c.onCloseSubtask} />
        </Suspense>
      </li>
    )
    : null)
  return (r, separator) => {
    const row = c.fieldColumns ? <FieldColumnsRow key={r.task.id} task={r.task} defs={c.projectFieldDefs} row={line(r, separator)} /> : line(r, separator)
    const add = below(r)
    return add ? [row, add] : row
  }
}

/** The key of the "Add task below" line, the same under whichever row it is drawn. */
const ADD_BELOW_KEY = 'add-below'

/** A group's rows with a row's "Add task below" line taken out of its pair, so it is their sibling. */
function flatRows(children: ReactNode[]): ReactNode[] {
  return children.some(Array.isArray) ? children.flatMap((n) => (Array.isArray(n) ? n : [n])) : children
}

/**
 * The context fields that a row reads only for itself (its cursor, its tick, its
 * progress, its project…); each row compares its own answers instead. A write gives
 * new maps of progress, blockers, flow and habits, and comparing them as a whole made
 * every row of a 2,000-row list again after each completion (list-rendering-at-scale
 * D6). `siblingPos` is written on the rows by SiblingAria, not drawn.
 */
const ROW_FIELDS = new Set<keyof RowContext>(['selectedId', 'inlineId', 'expandedId', 'dropAt', 'draggingId', 'ticked', 'addingUnder', 'addingBelow', 'onAddedBelow', 'onCloseSubtask', 'subtaskAddOpen', 'openSubtaskAdd', 'subtaskAddEnds',
  'progress', 'blocked', 'flow', 'habits', 'isReadOnly', 'projectMap', 'memberMap', 'siblingPos', 'renderInline'])

const sameProgress = (a: Progress | undefined, b: Progress | undefined): boolean => a === b || (!!a && !!b && a.done === b.done && a.total === b.total)
const sameHabit = (a: HabitStats | undefined, b: HabitStats | undefined): boolean =>
  a === b || (!!a && !!b && a.current === b.current && a.best === b.best && a.pending === b.pending && a.overdue === b.overdue && a.kept === b.kept && a.keptOf === b.keptOf && a.strength === b.strength && a.atRisk === b.atRisk && a.backOnTrack === b.backOnTrack)

/**
 * The rows that may read differently from `b` than from `a` (incremental-list-updates D3),
 * worked out once per pair of contexts: the rows the cursor, editing, expanded, adding and
 * drop fields name in either, and the keys the patched maps noted. Null when it cannot
 * say (a map worked out in full, a new tick set, a drag that starts or ends, new
 * projects or memberships): every row is compared.
 */
function mayChange(a: RowContext, b: RowContext): ReadonlySet<string> | null {
  if (a.ticked !== b.ticked || !a.draggingId !== !b.draggingId || a.isReadOnly !== b.isReadOnly || a.projectMap !== b.projectMap || a.memberMap !== b.memberMap) return null
  const ids = new Set<string>()
  for (const x of [a.selectedId, b.selectedId, a.inlineId, b.inlineId, a.expandedId, b.expandedId, a.draggingId, b.draggingId, a.addingUnder, b.addingUnder, a.addingBelow?.at, b.addingBelow?.at, a.dropAt?.id, b.dropAt?.id, a.subtaskAddOpen, b.subtaskAddOpen]) if (x) ids.add(x)
  // An "Add a subtask" line names a parent, but the row that draws it is the one its
  // visible subtree ends at: that row may read differently too (quick-subtask-add).
  if (a.selectedId !== b.selectedId || a.subtaskAddOpen !== b.subtaskAddOpen) {
    for (const x of [a.selectedId, b.selectedId, a.subtaskAddOpen, b.subtaskAddOpen]) {
      const end = x ? (b.subtaskAddEnds.get(x) ?? a.subtaskAddEnds.get(x)) : undefined
      if (end) ids.add(end)
    }
  }
  const maps: [object | undefined, object | undefined][] = [[a.progress, b.progress], [a.blocked, b.blocked], [a.flow, b.flow], [a.habits, b.habits]]
  for (const [x, y] of maps) {
    if (x === y) continue
    const keys = x && y ? keysBetween(x, y) : null
    if (!keys) return null
    for (const k of keys) ids.add(k)
  }
  return ids
}

/**
 * Whether row `r` reads the same from the ROW_FIELDS of `a` (the context its element
 * was made with) as of `b`. A field that is the same object is not looked into, so a
 * cursor move compares two ids per row and a write looks up only the maps it renewed.
 */
function sameForRow(a: RowContext, b: RowContext, r: Row): boolean {
  if (a === b) return true
  const task = r.task
  const id = task.id
  const is = (x: unknown) => x === id
  if (is(a.selectedId) !== is(b.selectedId) || is(a.inlineId) !== is(b.inlineId) || is(a.expandedId) !== is(b.expandedId)) return false
  if (is(a.draggingId) !== is(b.draggingId) || !a.draggingId !== !b.draggingId || is(a.addingUnder) !== is(b.addingUnder) || is(a.addingBelow?.at) !== is(b.addingBelow?.at)) return false
  // The row draws a line for each mark whose parent is selected or open (quick-subtask-add).
  if (r.subtaskAdds) {
    const role = a.isReadOnly !== b.isReadOnly
    const marks = (c: RowContext) => r.subtaskAdds!.map((m) => `${m.task.id === c.selectedId ? 's' : ''}${m.task.id === c.subtaskAddOpen ? 'o' : ''}${role && c.isReadOnly(m.task) ? 'r' : ''}`).join()
    if (marks(a) !== marks(b)) return false
  }
  if ((is(a.dropAt?.id) ? a.dropAt!.zone : null) !== (is(b.dropAt?.id) ? b.dropAt!.zone : null)) return false
  if ((is(a.dropAt?.id) ? a.dropAt!.depth : null) !== (is(b.dropAt?.id) ? b.dropAt!.depth : null)) return false
  if ((is(a.dropAt?.id) ? a.dropAt!.note : null) !== (is(b.dropAt?.id) ? b.dropAt!.note : null)) return false
  if (a.ticked !== b.ticked && a.ticked.has(id) !== b.ticked.has(id)) return false
  if (a.progress !== b.progress && !sameProgress(a.progress.get(id), b.progress.get(id))) return false
  if (a.blocked !== b.blocked && a.blocked.get(id) !== b.blocked.get(id)) return false
  if (a.flow !== b.flow && (a.flow?.waitsFor(id) ?? null) !== (b.flow?.waitsFor(id) ?? null)) return false
  if (a.habits !== b.habits && !sameHabit(a.habits.get(id), b.habits.get(id))) return false
  if (a.isReadOnly !== b.isReadOnly && a.isReadOnly(task) !== b.isReadOnly(task)) return false
  const pid = task.project_id
  if (pid && a.projectMap !== b.projectMap && a.projectMap.get(pid) !== b.projectMap.get(pid)) return false
  if (pid && taskPeople(task).length && a.memberMap !== b.memberMap && a.memberMap.get(pid) !== b.memberMap.get(pid)) return false
  return !(is(b.inlineId) && a.renderInline !== b.renderInline)
}

const EMPTY_IDS: ReadonlySet<string> = new Set()

const sameContext = (a: RowContext, b: RowContext): boolean => {
  for (const k of Object.keys(b) as (keyof RowContext)[]) if (!ROW_FIELDS.has(k) && a[k] !== b[k]) return false
  return Object.keys(a).length === Object.keys(b).length
}

/**
 * rowRenderer with each row's element kept while nothing it shows changed
 * (list-rendering-at-scale): a cursor move, a tick or an expanded row gives the
 * same element to every other row, which React passes over without comparing
 * its props. A list draws up to 2,000 rows, and making their elements again took
 * most of a cursor move. Rows are new objects whenever their task or place
 * changes; anything else that changes clears the cache.
 */
export function useRowRenderer(c: RowContext): RenderRow {
  // A row's words ("You", "Former member") follow the language.
  const language = useLanguageVersion()
  const cache = useRef<{ c: RowContext | null; language: number; rows: WeakMap<Row, { c: RowContext; el: ReactNode; separator: boolean }> }>({ c: null, language, rows: new WeakMap() })
  const held = cache.current
  if (!held.c || held.language !== language || !sameContext(held.c, c)) held.rows = new WeakMap()
  held.c = c
  held.language = language
  const rows = held.rows
  const render = rowRenderer(c)
  // The rows that may read differently, worked out once per earlier context: a kept row
  // moves its context forward, so nearly every row shares the last one, and a row outside
  // them is kept without a look at its answers (incremental-list-updates D3).
  const changed = new Map<RowContext, ReadonlySet<string> | null>()
  return (r, separator = false) => {
    const hit = rows.get(r)
    if (hit && hit.separator === separator) {
      let ids = changed.get(hit.c)
      if (ids === undefined) changed.set(hit.c, (ids = hit.c === c ? EMPTY_IDS : mayChange(hit.c, c)))
      if ((ids && !ids.has(r.task.id)) || sameForRow(hit.c, c, r)) {
        hit.c = c
        return hit.el
      }
    }
    const el = render(r, separator)
    rows.set(r, { c, el, separator })
    return el
  }
}

export interface GroupedListProps {
  todayDropTarget?: (group: ListGroup) => boolean
  activeTodayDrop?: string | null
  contextualDrag?: boolean
  groups: ListGroup[]
  view: ListRoute['view']
  project?: Project
  fieldColumns: boolean
  /** A phone's project list with Number fields (#3791): the Columns sums as a line at the end, and per section. */
  fieldTotals?: boolean
  projectFieldDefs: FieldDef[]
  editable: boolean
  renderRow: RenderRow
  addingTo: string | null
  setAddingTo: (key: string | null) => void
  onToggleSection: (key: string) => void
  doneBySection: Map<string, Task[]>
  revealed: ReadonlySet<string>
  onReveal: (groupKey: string) => void
  toggleCollapsed: (id: string) => void
  collapsedGroups: ReadonlySet<string>
  projects: Project[]
  labels: Label[]
  /** The project's Completed group at the end of the list (project-completed-section). */
  /** A project's Completed group: its tasks (the count) and its rows, completed subtasks under their completed parent (completed-subtasks-nested). */
  completed?: { tasks: Task[]; rows?: readonly Row[]; open: boolean; onToggle: () => void }
  /** The always-visible actions of Today's Earlier group, for its task ids (page-rhythm D6). */
  earlierActions?: (ids: readonly string[]) => ReactNode
  /** Upcoming's calendar events for a day, drawn above its tasks and outside the count. */
  eventsFor?: (key: string) => ReactNode
  /** Upcoming's later days while summarised (sidebar-brand-and-row-grid D8): closed bars with their count and first titles until opened. */
  summarised?: ReadonlySet<string>
  /** The row the cursor is on: drawn even before the rows above it (useRowLimit). */
  reveal?: string | null
  /** A tree list's positions among siblings, written as ARIA on its rows (SiblingAria). */
  siblingPos?: ReadonlyMap<string, { pos: number; size: number }>
  /** Whether the person may edit tasks of a project: its sub-project row takes a dropped task (subproject-inline D5). */
  canEdit?: (projectId: string) => boolean
  /** A task is being dragged: hidden empty sections show as drop targets (hide-empty-sections). */
  dragging?: boolean
}

/** Rows drawn in the first frame of a list, and added in each later idle moment. */
export const ROWS_PER_STEP = 150

const idle = (fn: () => void): (() => void) => {
  if (typeof requestIdleCallback === 'function') {
    const h = requestIdleCallback(fn, { timeout: 100 })
    return () => cancelIdleCallback(h)
  }
  const h = setTimeout(fn, 0)
  return () => clearTimeout(h)
}

/**
 * How many rows a list draws now (list-rendering-at-scale D1): a long list draws
 * its first rows in the first frame and the rest a step at a time in idle
 * moments, so opening a 2,000-task project shows its top at once; within a few
 * frames every row is in the document (focus, find in page, drag and drop and
 * screen readers reach all of them). A new list (`key`) starts again.
 */
function useRowLimit(key: string, total: number): number {
  const [state, setState] = useState({ key, limit: ROWS_PER_STEP })
  const limit = state.key === key ? state.limit : ROWS_PER_STEP
  useEffect(() => {
    if (state.key !== key) { setState({ key, limit: ROWS_PER_STEP }); return }
    if (limit >= total) return
    return idle(() => setState((s) => (s.key === key ? { key, limit: s.limit + ROWS_PER_STEP } : s)))
  }, [key, limit, total, state.key])
  return limit
}

const countRows = (groups: readonly ListGroup[]) => groups.reduce((n, g) => n + g.rows.length, 0)

/** The list's groups: section groups of a project (headings are drop targets), or headed groups. */
export function GroupedList(p: GroupedListProps) {
  const total = countRows(p.groups)
  const limit = useRowLimit(`${p.view}:${p.project?.id ?? ''}`, total)
  if (limit < total) {
    // Rows past the limit wait for a later step; the row the cursor is on is drawn at once.
    let drawn = 0
    const render = p.renderRow
    p = { ...p, renderRow: (r, separator) => (drawn++ < limit || r.task.id === p.reveal ? render(r, separator) : null) }
  }
  /** The rows of a group: a list, or a row group of the columns table (custom-fields). */
  const rowList = (children: ReactNode[], extra?: Record<string, string>) => (p.fieldColumns
    ? <div role="rowgroup" {...extra}>{flatRows(children)}</div>
    : <RowList extra={extra}>{flatRows(children)}</RowList>)
  // The Sub-projects group leads a project's list, its open sub-projects' rows inside it (subproject-inline D1).
  const lead = subProjectLead(p.groups)
  // Hidden empty sections (hide-empty-sections) are left out, and come back while a task is dragged.
  const all = lead ? p.groups.slice(lead.length) : p.groups
  const groups = p.dragging ? all : all.filter((g) => !g.hiddenEmpty)
  const emptyLine = groups.find((g) => g.key === EMPTY_SECTIONS)
  const subs = lead && <SubProjectsGroup key={SUB_PROJECTS} groups={lead} projects={p.projects} toggle={p.toggleCollapsed} canEdit={p.canEdit ?? (() => false)}
    rows={(g) => rowList(renderListRows(g.rows, p.renderRow), { 'aria-label': g.heading ?? '' })} />
  // First and last among the real sections: "No section" is not always there (a project
  // whose every task has a section, as after an import), so its slot is not assumed (GitHub issue 359).
  const sectionKeys = groups.filter((g) => g.section).map((g) => g.key)
  // A section's own Later is drawn inside its section (later-in-section D1).
  // A project's sections, or the Inbox's (inbox-sections D2).
  const sectioned = !!p.project || p.view === 'inbox'
  const laterOf = new Map(sectioned ? groups.flatMap((g) => (g.laterOf !== undefined ? [[g.laterOf, g] as const] : [])) : [])
  // The open rows drawn in the columns table (custom-fields "Total row under Number columns"):
  // departing ghosts and completed tasks kept in place are left out.
  const sums = p.fieldColumns || !!p.fieldTotals
  const totalTasks = sums
    ? groups.flatMap((g) => g.rows).filter((r) => !r.task.completed_at && !isGhost(r.task)).map((r) => r.task)
    : []
  // A subtotal under each section while more than one section holds open rows (#3498); with one, it would repeat the total.
  const subtotals = sums && sectioned && groups.filter((g) => g.section !== undefined && g.laterOf === undefined && g.rows.some((r) => !r.task.completed_at)).length > 1
  const body = [subs, ...groups.map((g) => (g.laterOf !== undefined && sectioned ? null : g.key === EMPTY_SECTIONS ? (p.fieldColumns ? null : <EmptySectionsLine key={g.key} g={g} toggle={p.toggleCollapsed} />)
    : g.section !== undefined && sectioned
    ? <SectionGroup key={g.key} g={g} subtotal={subtotals} later={laterOf.get(g.section?.id ?? '')} first={!g.section || g.key === sectionKeys[0]} last={!g.section || g.key === sectionKeys[sectionKeys.length - 1]} rowList={rowList} {...p} project={p.project ?? null} />
    : <HeadedGroup key={g.key} g={g} rowList={rowList} {...p} />)),
  p.fieldColumns && <FieldColumnsTotalRow key="total" defs={p.projectFieldDefs} tasks={totalTasks} />,
  !p.fieldColumns && p.fieldTotals && <FieldTotalsLine key="total" defs={p.projectFieldDefs} tasks={totalTasks} />,
  p.completed && p.completed.tasks.length > 0 && <CompletedGroup key="completed" c={p.completed} rowList={rowList} renderRow={p.renderRow} fieldColumns={p.fieldColumns} />]
  const aria = p.siblingPos ? <SiblingAria key="aria" positions={p.siblingPos} drawn={Math.min(limit, total)} /> : null
  const estimate = total > ROWS_PER_STEP ? <RowEstimate key="estimate" list={`${p.view}:${p.project?.id ?? ''}`} /> : null
  // The columns layout offers no arrow, so the Sub-projects group has no rows and stays outside the table (D6).
  return p.fieldColumns ? <>{subs}<FieldColumnsTable defs={p.projectFieldDefs}>{body.slice(1)}{aria}{estimate}</FieldColumnsTable>{emptyLine && <EmptySectionsLine g={emptyLine} toggle={p.toggleCollapsed} />}</> : <>{body}{aria}{estimate}</>
}

/** Rows read to estimate the height of the rows not drawn yet. */
const ESTIMATE_ROWS = 40

/**
 * The height a long list's rows not drawn yet stand at (list-rendering-at-scale D6):
 * the average of the rows drawn first, set on the list as `--row-estimate` for
 * `.row-offscreen`'s intrinsic size, so the scroll height (and where End or the
 * scroll bar lands) is close before every row has been drawn once. Read after the
 * first paint, from rows already laid out.
 */
function RowEstimate({ list }: { list: string }) {
  const marker = useRef<HTMLSpanElement>(null)
  // Full titles (full-task-titles D3) change how tall rows are: measured again when the
  // setting changes, a frame later, once <html> carries it (the provider above this list
  // sets the attribute in its own effect, after this one).
  const full = useFullTitles()
  const measured = useRef<boolean | null>(null)
  useEffect(() => {
    const measure = () => {
      const root = marker.current?.parentElement
      if (!root) return
      const heights: number[] = []
      for (const li of root.querySelectorAll<HTMLElement>('li[data-task-id]')) {
        if (heights.length >= ESTIMATE_ROWS) break
        if (typeof li.checkVisibility === 'function' && !li.checkVisibility({ contentVisibilityAuto: true })) continue
        const h = li.offsetHeight
        if (h > 0) heights.push(h)
      }
      if (heights.length) root.style.setProperty('--row-estimate', `${Math.round(heights.reduce((a, b) => a + b, 0) / heights.length)}px`)
    }
    const toggled = measured.current !== null && measured.current !== full
    measured.current = full
    if (!toggled || typeof requestAnimationFrame !== 'function') return measure()
    const raf = requestAnimationFrame(measure)
    return () => cancelAnimationFrame(raf)
  }, [list, full])
  return <span ref={marker} hidden />
}

/**
 * The tree list's aria-posinset and aria-setsize (assistive-tech-semantics), written
 * on the rows when the positions change or more rows are drawn: when a row leaves, every sibling's
 * position changes, and as React props that drew all 2,000 rows of a long list
 * again (list-rendering-at-scale). Screen readers read the same attributes.
 *
 * They are written after the change is on screen, a few milliseconds of rows at a
 * time in idle moments (performance-10k). Written in the commit, they took about
 * 40 ms of the phone profile after each completion in the 2,000-row project (the
 * query over every row and a new position on each sibling below it), in the same
 * block as the list's redraw, and a tap that came then waited for all of it.
 */
function SiblingAria({ positions, drawn }: { positions: ReadonlyMap<string, { pos: number; size: number }>; drawn: number }) {
  const marker = useRef<HTMLSpanElement>(null)
  // What each row element carries, so a change writes only the rows whose position
  // changed: reading both attributes of every row after each completion cost about
  // 10 ms in the phone profile (list-rendering-at-scale D6).
  const written = useRef(new WeakMap<HTMLElement, string>())
  useEffect(() => {
    const root = marker.current?.parentElement
    if (!root) return
    const seen = written.current
    // The list's items as the browser keeps them (a live collection): a query over every
    // row took about 15 ms of the phone profile in one piece (incremental-list-updates).
    const rows = root.getElementsByTagName('li')
    let i = 0
    const write = (li: HTMLElement) => {
      const at = li.hasAttribute('aria-level') ? positions.get(li.dataset.taskId!) : undefined
      const want = at ? `${at.pos}/${at.size}` : ''
      if (seen.get(li) === want) return
      seen.set(li, want)
      if (at) {
        if (li.getAttribute('aria-posinset') !== String(at.pos)) li.setAttribute('aria-posinset', String(at.pos))
        if (li.getAttribute('aria-setsize') !== String(at.size)) li.setAttribute('aria-setsize', String(at.size))
      } else {
        li.removeAttribute('aria-posinset')
        li.removeAttribute('aria-setsize')
      }
    }
    return inIdleSlices(() => {
      const li = rows[i++]
      if (li?.dataset.taskId) write(li)
      return i < rows.length
    })
    // Again when the positions change or more rows are drawn; a cursor move changes neither.
  }, [positions, drawn])
  return <span ref={marker} hidden />
}

/** Work in one idle moment, in ms: a tap that comes meanwhile waits about this long at most. */
const IDLE_SLICE_MS = 4

/** Runs `step` in idle moments (tasks where the browser has no idle callback) until it returns false; returns the cancel. */
function inIdleSlices(step: () => boolean): () => void {
  let stopped = false
  let cancel = () => {}
  const later = () => {
    if (typeof requestIdleCallback === 'function') {
      const h = requestIdleCallback(run, { timeout: 2000 })
      cancel = () => cancelIdleCallback(h)
    } else {
      const h = setTimeout(run, 0)
      cancel = () => clearTimeout(h)
    }
  }
  function run() {
    const end = performance.now() + IDLE_SLICE_MS
    let more = true
    while (more && !stopped && performance.now() < end) more = step()
    if (more && !stopped) later()
  }
  later()
  return () => { stopped = true; cancel() }
}

type RowList = (children: ReactNode[], extra?: Record<string, string>) => ReactNode

/**
 * A list of rows, in blocks once it is long (incremental-list-updates D5): the browser
 * skips the blocks far from the viewport instead of each row. A row keeps its block
 * from one drawing to the next (rowBlocks), so a row that comes or goes draws no other
 * row again. The blocks are presentational: the rows stay the items of this one list.
 */
function RowList({ children, extra }: { children: ReactNode[]; extra?: Record<string, string> }) {
  const memory = useRef<{ of: Map<string, string>; on: boolean; next: number; ids: string[]; blocks: RowBlock[] }>({ of: new Map(), on: false, next: 0, ids: [], blocks: [] })
  const m = memory.current
  // The phone list (its group headings have no fill): the rows of one list are one card. A mark on the
  // list, not a `:has()` rule over it, which would restyle the list on every change (issue 1179).
  const card = use(GroupBarContext) ? undefined : ''
  const shown = children.filter(isValidElement) as ReactElement[]
  m.on = shown.length >= BLOCKS_FROM || (m.on && shown.length >= BLOCK_ROWS)
  if (!m.on) {
    m.of = new Map()
    m.ids = []
    return <ul {...extra} data-phone-rows={card}>{children}</ul>
  }
  // The same rows in the same order (a write that changed none of this list's rows, or only their content): the same blocks.
  const ids = shown.map((el) => String(el.key))
  if (ids.length !== m.ids.length || ids.some((id, i) => id !== m.ids[i])) {
    m.blocks = rowBlocks(ids, m.of, () => `block-${m.next++}`)
    m.of = blockOf(m.blocks)
    m.ids = ids
  }
  // Blocks hold consecutive rows, so each is a slice of the rows in order.
  let at = 0
  return (
    <ul {...extra} data-phone-rows={card}>
      <RowBlockContext value>
        {m.blocks.map((b) => (
          <li key={b.key} role="none" className="row-block" style={{ '--block-rows': b.ids.length } as CSSProperties}>
            <ul role="none">{shown.slice(at, (at += b.ids.length))}</ul>
          </li>
        ))}
      </RowBlockContext>
    </ul>
  )
}

/**
 * The line after a project's sections while its empty ones are hidden (hide-empty-sections):
 * how many there are, and Show or Hide on this device.
 */
function EmptySectionsLine({ g, toggle }: { g: ListGroup; toggle: (key: string) => void }) {
  return (
    <p className="mx-2 mb-3 flex items-center gap-1 border-t border-soft pt-3 text-meta text-muted" data-empty-sections>
      <Icon name="eye-off" size="xs" className="text-faint" />
      <span>{g.heading}</span>
      <button type="button" className="rounded-chip px-1.5 py-0.5 text-meta text-accent hover:bg-sunken dark:hover:bg-raised" aria-expanded={!g.folded} onClick={() => toggle(g.openKey!)}>
        {g.folded ? t('Show') : t('Hide')}
      </button>
    </p>
  )
}

/** Project list grouped by section (board-view). */
function SectionGroup({ g, later, first, last, rowList, project, subtotal = false, ...p }: Omit<GroupedListProps, 'project'> & { g: ListGroup; later?: ListGroup; first: boolean; last: boolean; rowList: RowList; project: Project | null; subtotal?: boolean }) {
  const key = g.section?.id ?? ''
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  return (
    <section role={p.fieldColumns ? 'rowgroup' : undefined} className="mb-3 rounded-control data-drop-active:ring-2 data-drop-active:ring-accent" data-drop-target={sectionTarget(key)}>
      <SectionHeader
        section={g.section ?? null}
        count={g.count ?? 0}
        layout="list"
        editable={p.editable}
        first={first}
        last={last}
        collapsed={g.sectionCollapsed}
        onToggleCollapse={() => p.onToggleSection(key)}
        onAdd={(e) => {
          if (!desktop && project && requestQuickAddSheet({ projectId: project.id, sectionId: g.section?.id ?? null, sectionName: g.heading ?? t('No section'), trigger: e.currentTarget })) return
          p.setAddingTo(key)
        }}
        completed={p.doneBySection.get(key)?.length ?? 0}
        revealed={p.revealed.has(g.key)}
        onReveal={() => p.onReveal(g.key)}
      />
      {p.addingTo === key && p.editable && (
        <SectionQuickAdd project={project} sectionId={g.section?.id ?? null} sectionName={g.heading ?? t('No section')} projects={p.projects} labels={p.labels} onClose={() => p.setAddingTo(null)} />
      )}
      {/* Named by its section, so a screen reader says which list of how many tasks it entered (accessibility-aa). */}
      {rowList(renderListRows(g.rows, p.renderRow), { 'aria-label': g.heading ?? t('No section') })}
      {g.count === 0 && p.revealed.has(g.key) && rowList(
        renderListRows((p.doneBySection.get(key) ?? []).map((task) => flatRow(task)), p.renderRow),
        { 'data-revealed-completed': '' },
      )}
      {later && <SectionLater g={later} rowList={rowList} renderRow={p.renderRow} onToggle={() => p.toggleCollapsed(later.openKey!)} />}
      {subtotal && (p.fieldColumns ? <FieldColumnsTotalRow defs={p.projectFieldDefs} section
        tasks={[...g.rows, ...(later?.rows ?? [])].filter((r) => !r.task.completed_at && !isGhost(r.task)).map((r) => r.task)} />
        : <FieldTotalsLine defs={p.projectFieldDefs} section
        tasks={[...g.rows, ...(later?.rows ?? [])].filter((r) => !r.task.completed_at && !isGhost(r.task)).map((r) => r.task)} />)}
    </section>
  )
}

/**
 * A section's deferred and parked tasks after its active ones (later-in-section D1): a quiet
 * folded heading with their count, the section's bar staying the only bar; open, their rows.
 */
function SectionLater({ g, rowList, renderRow, onToggle }: { g: ListGroup; rowList: RowList; renderRow: RenderRow; onToggle: () => void }) {
  return (
    <div data-group={g.key} data-section-later>
      <ListGroupHeader title={g.heading ?? ''} count={g.count} collapsed={g.folded} onToggle={onToggle} bar={false} level={3} />
      {!g.folded && rowList(renderListRows(g.rows, renderRow), g.heading ? { 'aria-label': g.heading } : undefined)}
    </div>
  )
}

/**
 * A group bar inside the columns table (custom-fields) is a row of its own, one cell wide,
 * since a table holds only row groups and rows (subprojects-above-tasks: the Tasks and Later bars).
 */
/** What a Completed group's count is read as. */
const completedCount = (n: number) => t('{n, plural, one {# completed task} other {# completed tasks}}', { n })

function inTable(table: boolean, header: ReactNode): ReactNode {
  return table ? <div role="row" data-group-row><div role="cell">{header}</div></div> : header
}

/** A date, project, Later or Blocked group; collapsible per device. */
function HeadedGroup({ g, rowList, view, collapsedGroups, toggleCollapsed, renderRow, earlierActions, projects, fieldColumns, eventsFor, summarised, todayDropTarget, activeTodayDrop, contextualDrag, editable }: GroupedListProps & { g: ListGroup; rowList: RowList }) {
  const events = view === 'upcoming' ? eventsFor?.(g.key) ?? null : null
  if (g.rows.length === 0 && g.folded === undefined && !g.projected?.length && !events) return null
  const project = g.project ? projects.find((pr) => pr.id === g.project) : undefined
  // Today's Earlier group (page-rhythm D5): folded above five tasks until this device chooses;
  // Upcoming's Start with Today shares the choice (upcoming-start-with-today D2).
  const earlier = (view === 'today' || view === 'upcoming') && g.key === 'earlier'
  // A summarised later day (sidebar-brand-and-row-grid D8) is closed until this device opens it.
  const summary = !earlier && !!summarised?.has(g.key)
  // The heading's fold, as a native list folds it too (groupFold).
  const fold = groupFold({ ...g, folded: undefined }, { view, collapsedGroups, summarised, sectioned: false, onToggleSection: () => {}, toggleCollapsed: () => {} })
  const collapsed = fold.collapsed
  const toggle = () => fold.setOpen(collapsed)
  // Every closed day of Upcoming that holds tasks reads as a summarised bar, however it was closed (#2203):
  // a date, Today and its parts, or Today grouped by None (`day:all`). Other lists keep the count only.
  const closedDay = collapsed && liveRows(g.rows) > 0 && (summary || (view === 'upcoming' && (!!g.dropDay || g.key === 'day:all')))
  const section = (
    // Upcoming's day groups take a dragged task anywhere on them (upcoming-drag), resolved by the drag as `drop:day:<date>`.
    <section className={`${closedDay ? 'mb-1' : 'mb-3'}${g.edge ? ' border-s-[3px] border-strong ps-1' : ''}${g.dropDay ? ' rounded-control data-drop-active:ring-2 data-drop-active:ring-accent' : ''}${activeTodayDrop === g.key ? ' rounded-control ring-2 ring-accent' : ''}`} data-group={g.key} data-day-summary-bar={closedDay ? '' : undefined}
      data-drop-target={todayDropTarget?.(g) ? `today-group:${g.key}` : undefined}
      data-task-drop={g.dropDay ? `day:${g.dropDay}` : undefined}
      style={g.edge && project?.color ? { borderInlineStartColor: project.color } : undefined}>
      {g.folded !== undefined ? inTable(fieldColumns, barDrop(editable && g.dropProject ? taskDrop.project(g.dropProject) : undefined, (
        <ListGroupHeader title={g.heading ?? ''} count={g.count} detail={g.folded ? g.detail : undefined} collapsed={g.folded} onToggle={() => toggleCollapsed(g.openKey ?? BLOCKED_OPEN_KEY)}
          actions={view === 'today' && g.key === 'done' ? <LogWinAction /> : undefined}
          actionsAlwaysVisible={g.key === 'done'} />
      ))) : g.heading && inTable(fieldColumns, barDrop(g.dropPart && `part:${g.dropPart}`, (
        <ListGroupHeader title={g.heading} count={g.note || (events && liveRows(g.rows) === 0) ? undefined : liveRows(g.rows)} note={activeTodayDrop === g.key ? t('Move to {project}', { project: g.heading }) : g.note} kind={g.named ? 'named' : 'generated'}
          icon={project?.icon} countLabel={view === 'completed' ? completedCount : undefined} level={g.edge ? 3 : undefined}
          collapsed={collapsed} onToggle={toggle} detail={closedDay ? <SummaryTitles rows={g.rows} /> : undefined}
          actions={earlier ? earlierActions?.(g.rows.filter((r) => !isGhost(r.task)).map((r) => r.task.id)) : undefined} actionsAlwaysVisible={earlier} />
      ), g.dropPart))}
      {contextualDrag && todayDropTarget?.(g) && (
        <div data-promote-context="" data-drop-target={`today-context-promote:${g.key}`}
          className="my-1 rounded-control border border-dashed border-strong px-3 py-2 text-meta text-muted data-drop-active:border-accent data-drop-active:bg-accent-soft">
          {t('Make top-level for today')}
        </div>
      )}
      {g.hint && g.folded === false && <p className="mb-1 px-1 text-meta text-muted" data-group-hint>{g.hint}</p>}
      {g.folded && g.soon?.length ? <WaitingSoonList soon={g.soon} onOpenGroup={() => toggleCollapsed(g.openKey ?? BLOCKED_OPEN_KEY)} /> : null}
      {!(g.heading && g.folded === undefined && collapsed) && events}
      {!(g.heading && g.folded === undefined && collapsed) && rowList(renderListRows(g.rows, renderRow), g.heading ? { 'aria-label': g.heading } : undefined)}
      {/* Upcoming's projected occurrences after the day's tasks, outside its count (series-occurrences D4). */}
      {!(g.heading && collapsed) && (g.projected?.length || g.projectedNote) ? <Suspense fallback={null}><ProjectedGroupRows g={g} projects={projects} /></Suspense> : null}
    </section>
  )
  // Completed by day, then project: the day's heading above its first project block.
  return g.over ? <><h2 className="mt-4 mb-1 px-1 text-body font-semibold text-strong" data-day-heading>{g.over}</h2>{section}</> : section
}

/** The device key that records a summarised day as opened (the collapsed-groups store keeps the exceptions). */

/** How many days with tasks Upcoming lists in full before it summarises (sidebar-brand-and-row-grid D8). */
export const FULL_DAYS = 3

/**
 * Upcoming's later days while Later days is Summarised: every date group after the
 * first three that have tasks. Event-only days count toward neither.
 */
export function summarisedDays(groups: readonly ListGroup[], inFull: boolean): ReadonlySet<string> {
  const out = new Set<string>()
  if (inFull) return out
  let days = 0
  for (const g of groups) {
    if (!g.dropDay || liveRows(g.rows) === 0) continue
    if (++days > FULL_DAYS) out.add(g.key)
  }
  return out
}

/**
 * Calm Upcoming for the list: the summarised days, and the rows the cursor steps through
 * (the rows of a closed summarised day are not, since they are not shown).
 */
export function useCalmUpcoming<R extends Row>(on: boolean, groups: readonly ListGroup[], rows: R[], inFull: boolean, collapsedGroups: ReadonlySet<string>): { summarised: ReadonlySet<string>; cursorRows: R[] } {
  const summarised = useMemo(() => summarisedDays(on ? groups : [], inFull), [on, groups, inFull])
  const cursorRows = useMemo(() => {
    if (summarised.size === 0) return rows
    const hidden = new Set<string>()
    for (const g of groups) if (summarised.has(g.key) && !collapsedGroups.has(groupKey('upcoming', summaryOpenKey(g.key)))) for (const r of g.rows) hidden.add(r.task.id)
    return hidden.size ? rows.filter((r) => !hidden.has(r.task.id)) : rows
  }, [rows, groups, summarised, collapsedGroups])
  return { summarised, cursorRows }
}

/** A closed Upcoming day's first titles, faint and cut with an ellipsis. */
function SummaryTitles({ rows }: { rows: Row[] }) {
  // Three titles, and a fourth root only to know whether to add the ellipsis.
  const titles: string[] = []
  for (const r of rows) {
    if (isGhost(r.task) || r.depth !== 0) continue
    titles.push(r.task.title || t('Untitled'))
    if (titles.length > 3) break
  }
  return <span className="text-faint" data-day-summary>{titles.slice(0, 3).join(', ')}{titles.length > 3 ? '…' : ''}</span>
}

/**
 * A bar that takes a dragged task, resolved by the drag as `drop:<value>`: Today's part
 * headings (day-parts D4, `part:<part>`) and a project's Tasks bar (subproject-inline D5,
 * `project:<id>`, as a drop on the sidebar's project).
 */
function barDrop(value: string | undefined, header: ReactNode, part?: string): ReactNode {
  if (!value) return header
  return <div className="rounded-control data-drop-active:ring-2 data-drop-active:ring-accent" data-task-drop={value} data-part-heading={part}>{header}</div>
}

/** Today's Done today header action (today-closed-list D6): quick add with "Log as done" on. */
function LogWinAction() {
  return (
    <Button variant="ghost" size="sm" icon="plus" className="text-meta" onClick={() => logWinRequest.request('today')} data-log-win>
      {t('Log a win')}
    </Button>
  )
}

/**
 * The project's completed tasks at the end of its list (project-completed-section):
 * closed by default, newest first; unchecking one puts it back among the open tasks.
 */
function CompletedGroup({ c, rowList, renderRow, fieldColumns }: { c: NonNullable<GroupedListProps['completed']>; rowList: RowList; renderRow: RenderRow; fieldColumns: boolean }) {
  return (
    <section role={fieldColumns ? 'rowgroup' : undefined} className="mb-3" data-completed-group>
      {inTable(fieldColumns, <ListGroupHeader title={t('Completed')} count={c.tasks.length} countLabel={completedCount} collapsed={!c.open} onToggle={c.onToggle} />)}
      {c.open && rowList(renderListRows(c.rows ?? c.tasks.map((task) => flatRow(task)), renderRow))}
    </section>
  )
}

/** The logbook pages through completions (completed-date-filters D4). */
export function LogbookMore({ total, limit, onMore }: { total: number; limit: number; onMore: () => void }) {
  if (total <= limit) return null
  return (
    <div className="mb-4 flex justify-center">
      <Button variant="secondary" size="sm" onClick={onMore} data-logbook-more>
        {t.rich('Show more {older}', { older: <span className="tabular-nums text-muted">{t('{n} older', { n: total - limit })}</span> })}
      </Button>
    </div>
  )
}
