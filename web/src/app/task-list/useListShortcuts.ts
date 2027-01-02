// Keyboard of the task list (keyboard-shortcuts "One shortcut registry with scopes"):
// the `list` scope, the `board` scope on a board and the project's `view` scope.
// The dispatcher resolves the key, these handlers act on the selection. A handler
// returns false when it does not apply, so the key keeps its default. A viewer may
// navigate and open tasks of a shared project, never change them: every handler
// that writes checks `writable` (or the task's own read-only state) first.
import { useTaskFeature } from '../../lib/allWorkspaces'
import type { Dispatch, RefObject, SetStateAction } from 'react'
import { detachOccurrence } from '../../lib/ops'
import type { ListColumn, ListRow } from '../../lib/listGroups'
import type { Step } from '../../lib/move'
import { toggleTracking } from '../../lib/timeEntries'
import type { Priority, Task } from '../../lib/types'
import type { Tree } from '../../lib/tree'
import { act } from '../actionError'
import { openDateForTasks, runBulk, trashTicked } from '../bulk/BulkActions'
import { panelTaskId, setPanelTaskId as setOpenId, settleFollow, sidePanelDocks, taskSplitDocks } from '../panel'
import { closeSidePanelFrom } from '../sidePanel'
import { navigate } from '../router'
import { openTaskPage } from '../taskTrail'
import type { useSelection } from '../selection'
import { blockedByFocus, deadlineFocus, deferFocus, estimateFocus, placeInDay } from '../signals'
import { isActivationTarget, isTypingTarget, useShortcutScope } from '../shortcuts'
import { runFocusPress } from '../focus/focusRequest'
import { deleteWithUndo, parkWithUndo, stepRowWithUndo, unparkWithUndo } from '../undoable'
import type { ListRoute } from './useListModel'
import { t } from '../../lib/i18n'
import { useSharing } from '../../lib/sharingFeature'
import { eveningUndoable, parentUndoable, priorityUndoable, skipOccurrence } from '../../lib/undoActions'
import { announceOnBoard } from '../boardShared'
import type { AddingBelow } from './belowLine'
import { duplicateTask } from '../../lib/duplicate'
import { isWontDo } from '../../lib/wontDo'
import { panelOpensPage } from '../../lib/rowClickPref'

/** The list's transient UI state the keys open and close. */
export interface ListUi {
  pickerFor: string | null
  setPickerFor: Dispatch<SetStateAction<string | null>>
  assignFor: string | null
  setAssignFor: Dispatch<SetStateAction<string | null>>
  prompt: Task | null
  setPrompt: Dispatch<SetStateAction<Task | null>>
  addingUnder: string | null
  setAddingUnder: Dispatch<SetStateAction<string | null>>
  /** The row whose "Add task below" line is open (add-below). */
  addingBelow: AddingBelow | null
  setAddingBelow: Dispatch<SetStateAction<AddingBelow | null>>
  setAddingTo: Dispatch<SetStateAction<string | null>>
  /** `from`: the row's More button, where the menu then opens. */
  openActions: (picker?: string | null, from?: HTMLElement | null) => void
}

export interface ShortcutContext {
  route: ListRoute
  projectId: string | null
  rows: ListRow[]
  tree: Tree<Task> | null
  board: boolean
  columns: ListColumn[]
  /** Ids of every row, in order (the tick order). */
  tickRows: string[]
  ticked: string[]
  selection: ReturnType<typeof useSelection>
  selectedId: string | null
  setSelectedId: (id: string | null) => void
  manual: boolean
  /** A keyboard move while another order is shown switches the list to manual order first (list-display-options D4). */
  onReorder?: () => void
  /** A list with its own order (a label page, view-manual-order D4): one step within the task's group. */
  moveInView?: (id: string, step: Step) => Promise<boolean>
  treeView: boolean
  /** Today or Upcoming with Nest subtasks (builtin-view-options D5): Left and Right fold the tree, nothing indents. */
  nested?: boolean
  projectReadOnly: boolean
  projectEditable: boolean
  isReadOnly: (task: Task | undefined) => boolean
  taskMap: Map<string, Task>
  today: string
  userId?: string
  ui: ListUi
  quickAddRef: RefObject<HTMLTextAreaElement | null>
  toggleCollapsed: (id: string, force?: boolean) => void
  toggleComplete: (id: string, completed: boolean) => Promise<void>
  acceptPrompt: () => void
  moveToSection: (task: Task, key: string) => void
  toggleViewMode: () => void
  /** Fold (true) or unfold a board column on this device (board-polish D1). */
  foldColumn?: (key: string, folded: boolean) => void
  /** F2: edit the selected task's title in place (inline-task-editing). */
  editInline?: (id: string) => void
  /** The row whose details are shown under it, and its setter (row-expand D1, D4). */
  expandedId: string | null
  setExpandedId: (id: string | null) => void
}

/** Selecting tasks moves keyboard attention to the list: a sidebar project left
 * focused by a click must not take the next Alt+Up/Down (manual-ordering). A data
 * attribute, not the translated group name, so it holds in every language. */
function leaveSidebar() {
  if ((document.activeElement as HTMLElement | null)?.closest?.('[data-project-row]')) (document.activeElement as HTMLElement).blur()
}

/** The key was pressed on a row's revealed actions (rows-v2 D7): Tab keeps its browser meaning there. */
function inRowActions(e: KeyboardEvent): boolean {
  return !!(e.target as HTMLElement | null)?.closest?.('[data-row-actions]')
}

export function useListShortcuts(c: ShortcutContext) {
  const { rows, selectedId, setSelectedId, selection, ticked, ui, isReadOnly } = c
  const idx = rows.findIndex((r) => r.task.id === selectedId)
  const row = idx >= 0 ? rows[idx] : undefined
  // A viewer may navigate and open tasks of a shared project, never change them.
  const writable = !!row && !isReadOnly(row.task)
  // `y` does nothing while the task's workspace has Time tracking off (workspace-feature-switches D4, all-workspaces D5).
  const taskOn = useTaskFeature()
  // Shift+A does nothing with Sharing off, but in a project that has other people (sharing-switch D3).
  const sharing = useSharing()
  // Placing in the Day view is the Calendar's time blocking.

  const indent = (r: ListRow, at: number) => {
    // The previous visible sibling: scan upwards at the same depth, stopping at an ancestor.
    for (let i = at - 1; i >= 0; i--) {
      const prev = rows[i]
      if (prev.depth < r.depth) return
      if (prev.depth === r.depth && prev.parent === r.parent) {
        c.toggleCollapsed(prev.task.id, false)
        act(parentUndoable(r.task.id, prev.task.id))
        return
      }
    }
  }
  const outdent = (r: ListRow) => {
    if (!c.tree || r.parent === null) return
    const grandparent = c.tree.nodes.get(r.parent)?.parent ?? null
    act(parentUndoable(r.task.id, grandparent))
  }
  const openFor = (focus: { request(id: string): void }) => () => {
    if (!row || !writable) return false
    focus.request(row.task.id)
    setOpenId(row.task.id)
  }
  const extend = (dir: 1 | -1) => () => {
    const order = c.board ? (c.columns.find((col) => col.cards.some((task) => task.id === selectedId))?.cards.map((task) => task.id) ?? c.tickRows) : c.tickRows
    const at = selectedId ? order.indexOf(selectedId) : -1
    const next = order[Math.max(0, Math.min(order.length - 1, at + dir))]
    if (!next) return false
    if (selection.ticked.size === 0 && selectedId) selection.toggle(selectedId)
    selection.extendTo(next, order)
    setSelectedId(next)
  }
  const moveBy = (how: Step) => () => {
    // Keyboard moves (manual-ordering): only in manually ordered views; the selection stays on the moved task; edges do nothing.
    if (!c.manual || !selectedId) return false
    if (c.moveInView) { act(c.moveInView(selectedId, how)); return }
    c.onReorder?.()
    act(stepRowWithUndo(selectedId, how))
  }
  /** The selected (or open) task, for occurrence keys; false when it is missing or read-only. */
  const occurrence = () => {
    const id = row?.task.id ?? panelTaskId()
    return !id || isReadOnly(row?.task ?? c.taskMap.get(id)) ? null : id
  }
  useShortcutScope('view', {
    'project.view-mode': () => { if (!c.projectId) return false; c.toggleViewMode() },
    // P processes the Inbox one task at a time (inbox-split D3), as its primary action does.
    'inbox.process': () => { if (c.route.view !== 'inbox' || rows.length === 0) return false; navigate({ view: 'triage' }) },
    // f puts the selected task in today's focus or takes it out (fewer-destinations D5), by the rules of the task menus.
    'today.focus': () => { if (c.route.view !== 'today' || !row || row.task.completed_at) return false; runFocusPress(row.task.id) },
  }, { view: c.route.view })
  useShortcutScope('list', {
    'list.escape': (e) => {
      const target = e.target as HTMLElement | null
      if (isTypingTarget(target)) target!.blur()
      // Escape inside the side panel closes it (task-side-panel D4).
      else if (closeSidePanelFrom(target)) return
      else if (ui.pickerFor) ui.setPickerFor(null)
      else if (ui.assignFor) ui.setAssignFor(null)
      else if (ui.prompt) ui.setPrompt(null)
      else if (ui.addingUnder) ui.setAddingUnder(null)
      else if (ui.addingBelow) ui.setAddingBelow(null)
      else if (panelTaskId() && !taskSplitDocks()) setOpenId(null)
      // The details of an expanded row close before the selection clears (row-expand D1).
      else if (c.expandedId) c.setExpandedId(null)
      else if (selection.ticked.size) selection.clear()
      // On the Inbox's split the pane follows the cursor: Escape clears both (inbox-split D1);
      // the side panel keeps its task (task-side-panel D4).
      else if (panelTaskId() && !sidePanelDocks()) { setOpenId(null); setSelectedId(null) }
      else setSelectedId(null)
    },
    'list.move-up': moveBy(-1), 'list.move-down': moveBy(1), 'list.move-top': moveBy('top'), 'list.move-bottom': moveBy('bottom'),
    // Ctrl/⌘+A selects every row once something is ticked (bulk-edit D2); before that it keeps selecting the page's text.
    'list.select-all': () => { if (selection.ticked.size === 0) return false; selection.selectAll() },
    'list.tick': () => { if (!row) return false; selection.toggle(row.task.id) },
    'list.extend-down': extend(1), 'list.extend-up': extend(-1),
    // The heading of the selected task's section takes focus (#3784): its menu, rename and move keys work there.
    'list.section-heading': () => {
      const sid = row?.task.section_id
      const head = sid ? document.querySelector<HTMLElement>(`[data-section-heading="${CSS.escape(sid)}"]`) : null
      const target = head?.querySelector<HTMLElement>('[data-group-toggle], button')
      if (!target) return false
      target.focus()
    },
    'list.actions': () => { if (!ticked.length && !selectedId) return false; ui.openActions() },
    'list.down': () => { leaveSidebar(); setSelectedId(rows[Math.min(rows.length - 1, idx + 1)]?.task.id ?? null) },
    'list.up': () => { leaveSidebar(); setSelectedId(rows[Math.max(0, idx - 1)]?.task.id ?? null) },
    // ← shows less, → shows more (row-expand D1): the details close first and open last, around the subtasks.
    'list.collapse': () => {
      if (!row) return false
      if (c.expandedId === row.task.id) c.setExpandedId(null)
      else if (!c.treeView && !c.nested) return false
      else if (row.hasChildren && !row.collapsed) c.toggleCollapsed(row.task.id, true)
      else if (row.parent) setSelectedId(row.parent)
    },
    'list.expand': () => {
      if (!row) return false
      if ((c.treeView || c.nested) && row.hasChildren && row.collapsed) c.toggleCollapsed(row.task.id, false)
      else if (!c.board) c.setExpandedId(row.task.id)
      else return false
    },
    'list.open': (e) => {
      if (ui.prompt) { c.acceptPrompt(); return }
      // Enter on a focused button or link is that control's own (the panel's tabs, a version's expander).
      if (!selectedId || isActivationTarget(e.target)) return false
      // On the Inbox's split the task is already beside the list: Enter opens its page (inbox-split D1).
      // The side panel shows it first, then opens its page (task-side-panel D4).
      // "Double-click and Enter: Keep it in the panel" (#3311) leaves it there.
      settleFollow()
      if (taskSplitDocks() && (!sidePanelDocks() || (panelTaskId() === selectedId && panelOpensPage()))) openTaskPage(selectedId)
      else setOpenId(selectedId)
    },
    'list.add-subtask': () => {
      if (!row || !writable || c.board) return false
      c.toggleCollapsed(row.task.id, false)
      ui.setAddingBelow(null)
      ui.setAddingUnder(row.task.id)
    },
    // Tab inside a row's revealed actions moves between them (rows-v2 D7), never indents.
    'list.indent': (e) => { if (!row || !writable || !c.treeView || inRowActions(e)) return false; indent(row, idx) },
    'list.outdent': (e) => { if (!row || !writable || !c.treeView || inRowActions(e)) return false; outdent(row) },
    'list.complete': () => {
      if (ticked.length) { act(runBulk(ticked, { kind: 'complete' })); return }
      if (!row || !writable) return false
      const completing = !row.task.completed_at
      // The cursor moves on at once (motion-v2 D2): the next completion never waits for the row
      // to leave. A repeating task stays in the list with its next date, and so does the cursor.
      if (completing && !row.task.recurrence) setSelectedId((rows[idx + 1] ?? rows[idx - 1])?.task.id ?? null)
      act(c.toggleComplete(row.task.id, completing))
    },
    // Won't do (wont-do-key): the menus' action, with its toast and Undo; again on a Won't do task reopens it.
    'list.wont-do': () => {
      if (ticked.length) { act(runBulk(ticked, { kind: 'wont-do' })); return }
      if (!row || !writable) return false
      if (row.task.completed_at) {
        if (!isWontDo(row.task)) return false
        act(c.toggleComplete(row.task.id, false))
        return
      }
      if (!row.task.recurrence) setSelectedId((rows[idx + 1] ?? rows[idx - 1])?.task.id ?? null)
      act(runBulk([row.task.id], { kind: 'wont-do' }))
    },
    'list.priority': (_event, _shortcut, chord) => {
      const priority = Number(chord.key) as Priority
      if (ticked.length) { act(runBulk(ticked, { kind: 'priority', priority })); return }
      if (!selectedId || (row && !writable)) return false
      act(priorityUndoable(selectedId, priority))
    },
    'list.labels': () => {
      if (ticked.length) { ui.openActions('labels'); return }
      if (!row || !writable) return false
      ui.setPickerFor(row.task.id)
    },
    'list.assign': () => {
      if (ticked.length) { if (!sharing.anywhere) return false; ui.openActions('assign'); return }
      if (!row || !writable || !c.userId || !sharing.inProject(row.task.project_id)) return false
      ui.setAssignFor(row.task.id)
    },
    // Date and project keys (date-and-move-keys): the actions menu's own date dialog and Move picker.
    'list.date': () => {
      if (ticked.length) { openDateForTasks(ticked); return }
      if (!row || !writable) return false
      openDateForTasks([row.task.id])
    },
    'list.move': () => {
      if (ticked.length) { ui.openActions('move'); return }
      if (!row || !writable) return false
      ui.openActions('move')
    },
    'list.delete': () => {
      if (ticked.length) { act(trashTicked(ticked)); return }
      if (!selectedId || (row && !writable)) return false
      act(deleteWithUndo(selectedId))
      setSelectedId(rows[idx + 1]?.task.id ?? rows[idx - 1]?.task.id ?? null)
    },
    'list.skip': () => {
      // Skip the current occurrence of the selected (or open) recurring task.
      const id = occurrence()
      if (!id) return false
      act(skipOccurrence(id))
    },
    'list.detach': () => {
      // "This occurrence only": detach a standalone copy and open it.
      const id = occurrence()
      if (!id) return false
      act(detachOccurrence(id).then((copy) => {
        if (copy) {
          setSelectedId(copy)
          setOpenId(copy)
        }
      }))
    },
    // Placement mode in the Day view (OpenSpec `time-blocking`).
    'list.schedule': () => { if (!row || !writable || row.task.completed_at || !taskOn(row.task, 'calendar')) return false; placeInDay(row.task, c.today) },
    'list.estimate': () => { if (!row || !writable) return false; estimateFocus.request(row.task.id); setOpenId(row.task.id) },
    'list.edit-inline': () => { if (!row || !writable || c.board || !c.editInline) return false; c.editInline(row.task.id) },
    // Start or stop tracking (time-tracking D5); a completed task offers no start.
    'list.track': () => { if (!row || !writable || !taskOn(row.task, 'time-tracking')) return false; act(toggleTracking(row.task.id, { canStart: !row.task.completed_at })) },
    'list.deadline': openFor(deadlineFocus),
    'list.defer': openFor(deferFocus),
    'list.blocked-by': openFor(blockedByFocus),
    // Park or un-park (someday-and-evening D5).
    'list.park': () => { if (!row || !writable) return false; act(row.task.start === 'someday' ? unparkWithUndo(row.task.id) : parkWithUndo(row.task.id)) },
    'list.evening': () => { if (!row || !writable) return false; act(eveningUndoable(row.task.id, !row.task.evening)) },
    // Duplicate the task and its open subtasks right below it (project-templates D6).
    'list.duplicate': () => { if (!row || !writable) return false; act(duplicateTask(row.task.id).then((id) => setSelectedId(id))) },
  })
  useBoardShortcuts(c, row)
}

/** The column whose header or folded strip has focus, when no card is selected (board-polish D5). */
function focusedColumn(columns: ListColumn[]): ListColumn | undefined {
  const el = (document.activeElement as HTMLElement | null)?.closest?.('[data-column]')
  if (!el || el.querySelector('[data-task-id]:focus-within')) return undefined
  return columns.find((x) => x.key === el.getAttribute('data-column'))
}

/** A column's name as the board shows it. */
const columnName = (col: ListColumn) => (col.completed ? t('Completed') : col.section ? col.section.name || t('Untitled section') : t('No section'))

/** The `board` scope: columns and cards; cards are not nested. A folded column shows no cards (board-polish). */
function useBoardShortcuts(c: ShortcutContext, row: ListRow | undefined) {
  const { columns, selectedId, setSelectedId } = c
  const col = c.board ? columns.findIndex((x) => !x.folded && x.cards.some((task) => task.id === selectedId)) : -1
  const pos = col >= 0 ? columns[col].cards.findIndex((task) => task.id === selectedId) : -1
  // `h` / `l` and `z` skip folded columns (board-polish D3).
  const firstCard = (from: number, dir: 1 | -1) => {
    for (let i = from; i >= 0 && i < columns.length; i += dir) if (!columns[i].folded && columns[i].cards.length) return columns[i].cards[0].id
    return null
  }
  const boardStep = (dir: 1 | -1) => () => {
    if (col < 0) setSelectedId(firstCard(0, 1))
    else setSelectedId(columns[col].cards[Math.max(0, Math.min(columns[col].cards.length - 1, pos + dir))].id)
  }
  const boardColumn = (dir: 1 | -1) => () => {
    if (col < 0) setSelectedId(firstCard(0, 1))
    else setSelectedId(firstCard(col + dir, dir) ?? selectedId)
  }
  const boardMove = (dir: 1 | -1) => () => {
    // Shift+←/→ moves the selected card to the adjacent column; it stays selected,
    // unless that column is folded: then a neighbour in the origin column is (D3).
    const target = columns[col + dir]
    if (!row || col < 0 || !target || !c.projectEditable) return
    c.moveToSection(row.task, target.key)
    if (!target.folded) return
    const cards = columns[col].cards
    setSelectedId(cards[pos + 1]?.id ?? cards[pos - 1]?.id ?? null)
    announceOnBoard(t('Moved to {name}', { name: columnName(target) }))
  }
  // `z` folds the selected card's column (the selection moves on) or toggles the focused column.
  const boardFold = () => {
    if (!c.foldColumn) return false
    if (col >= 0) {
      c.foldColumn(columns[col].key, true)
      setSelectedId(firstCard(col + 1, 1) ?? firstCard(col - 1, -1))
      return
    }
    const focused = focusedColumn(columns)
    if (!focused) return false
    c.foldColumn(focused.key, !focused.folded)
  }
  useShortcutScope('board', {
    'board.down': boardStep(1), 'board.up': boardStep(-1),
    'board.column-prev': boardColumn(-1), 'board.column-next': boardColumn(1),
    'board.move-prev': boardMove(-1), 'board.move-next': boardMove(1),
    'board.fold': boardFold,
    // On the board, `a` opens the quick add of the selected card's column.
    'board.add': () => { if (!c.projectEditable) return false; c.ui.setAddingTo(col >= 0 ? columns[col].key : columns[0]?.key ?? '') },
    // Cards are not nested: Tab keeps moving focus and never reaches the list's indent.
    'board.indent': () => undefined,
  }, { enabled: c.board })
}
