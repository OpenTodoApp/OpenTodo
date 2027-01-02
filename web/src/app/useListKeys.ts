// Keyboard handling shared by the Filter view and saved views: the `list` scope
// handlers for j / k, Enter, c, 1–4, Shift+L, Delete, e, d, n, Shift+N, Shift+E, → / ←
// and Esc (the shortcut registry names them; the shell's dispatcher resolves the keys).
import { isWontDo } from '../lib/wontDo'
import { useTaskFeature } from '../lib/allWorkspaces'
import { useEffect, useRef, useState } from 'react'
import type { Priority, Task } from '../lib/types'
import { blockedByFocus, deadlineFocus, deferFocus, estimateFocus } from './signals'
import { isActivationTarget, isTypingTarget, type ShortcutHandler, useShortcutScope } from './shortcuts'
import { registerListState } from './listActions'
import type { BulkList } from './bulk/useBulkList'
import { openDateForTasks, runBulk, trashTicked } from './bulk/BulkActions'
import { act } from './actionError'
import { completeWithUndo, deleteWithUndo, parkWithUndo, unparkWithUndo } from './undoable'
import { toggleTracking } from '../lib/timeEntries'
import { panelTaskId, setPanelTaskId, settleFollow, sidePanelDocks, usePanelTaskId } from './panel'
import { closeSidePanelFrom, useSidePanel } from './sidePanel'
import { openTaskPage } from './taskTrail'
import { eveningUndoable, priorityUndoable } from '../lib/undoActions'

export interface KeyRow {
  key: string
  task: Task
}

export interface ListKeys {
  rows: KeyRow[]
  selected: string | null
  setSelected: (key: string | null) => void
  openId: string | null
  setOpenId: (id: string | null) => void
  pickerFor: string | null
  setPickerFor: (id: string | null) => void
  /** Esc with nothing open and nothing to close. */
  onIdleEscape: () => void
  /** Handlers for further registry ids of the `list` scope (a saved view's `s` and `/`). */
  extra?: Partial<Record<string, ShortcutHandler>>
  /** While set (e.g. the view's own modal is open) no key is handled. */
  paused?: boolean
  /** Bulk selection (bulk-edit D2): x / Space tick, Shift+↓/↑ extend, `.`, Ctrl/⌘+A, and the action keys on the ticked set. */
  bulk?: BulkList
  /** The row (by key) whose details are shown under it (row-expand D1, D4); without a setter the list does not expand (a board layout). */
  expanded?: string | null
  setExpanded?: (key: string | null) => void
  /** The list keeps the side panel with the preference (task-side-panel): the Filter view, saved views, Next and Waiting. */
  sidePanel?: boolean
  /** A saved view's own order (view-manual-order D4): one step of the row's task within its group; false at the edge. */
  moveBy?: (row: KeyRow, step: -1 | 1 | 'top' | 'bottom') => Promise<boolean>
}

/** A list screen's cursor row and label picker, and the task the side panel shows. */
export function useListState() {
  const [selected, setSelected] = useState<string | null>(null)
  const [pickerFor, setPickerFor] = useState<string | null>(null)
  return { selected, setSelected, pickerFor, setPickerFor, openId: usePanelTaskId(), setOpenId: setPanelTaskId }
}

export function useListKeys(opts: ListKeys): void {
  // `y` does nothing while the task's workspace has Time tracking off (workspace-feature-switches D4, all-workspaces D5).
  const taskOn = useTaskFeature()
  const ref = useRef(opts)
  ref.current = opts
  // The Filter view and saved views expose their list to the command palette too
  // (search-and-command-palette D5), as TaskListView does.
  useEffect(() => registerListState({
    rows: () => ref.current.rows.map((r) => r.task),
    columns: () => null,
    selected: () => ref.current.rows.find((r) => r.key === ref.current.selected)?.task.id ?? null,
    select: (id) => ref.current.setSelected(id === null ? null : ref.current.rows.find((r) => r.task.id === id)?.key ?? null),
    openId: () => ref.current.openId,
    open: (id) => ref.current.setOpenId(id),
    readOnly: () => false,
    ticked: () => ref.current.bulk?.ticked ?? [],
    tick: (ids) => ref.current.bulk?.selection.set(ids),
    openActions: (picker) => ref.current.bulk?.openActions(picker ?? null),
    manual: () => !!ref.current.moveBy,
    ownOrder: () => !!ref.current.moveBy,
    moveBy: (id, step) => {
      const { rows, selected, moveBy } = ref.current
      const r = rows.find((x) => x.key === selected && x.task.id === id) ?? rows.find((x) => x.task.id === id)
      return r && moveBy ? moveBy(r, step) : Promise.resolve(false)
    },
    focusQuickAdd: () => false,
    toggleComplete: (id, completed) => completeWithUndo(id, completed),
    openLabels: (id) => ref.current.setPickerFor(id),
  }), [])
  // The `list` scope (keyboard-shortcuts): the dispatcher resolves the key, these
  // handlers act on the selection; a handler returns false when it does not apply.
  const o = opts
  const b = o.bulk
  const idx = o.rows.findIndex((r) => r.key === o.selected)
  const row = idx >= 0 ? o.rows[idx].task : undefined
  useSidePanel({ on: !!o.sidePanel, selectedTaskId: row?.id ?? null, ticking: !!b?.ticked.length, hasRows: o.rows.length > 0 })
  // An open task closes on Escape, except in the side panel, which never closes by itself (task-side-panel D4).
  const closable = !!o.openId && !sidePanelDocks()
  const openWith = (focus: { request(id: string): void }) => () => {
    if (!row) return false
    focus.request(row.id)
    o.setOpenId(row.id)
  }
  // Keyboard moves in a saved view's own order (view-manual-order); the selection stays on the row.
  const move = (step: -1 | 1 | 'top' | 'bottom') => () => {
    if (!o.moveBy || idx < 0) return false
    act(o.moveBy(o.rows[idx], step))
  }
  const extend = (dir: 1 | -1) => () => {
    if (!b) return false
    const at = row ? b.order.indexOf(row.id) : -1
    const next = b.order[Math.max(0, Math.min(b.order.length - 1, at + dir))]
    if (!next) return false
    if (b.ticked.length === 0 && row) b.selection.toggle(row.id)
    b.selection.extendTo(next)
    o.setSelected(o.rows.find((r) => r.task.id === next)?.key ?? null)
  }
  useShortcutScope('list', {
    'list.select-all': () => { if (!b || b.ticked.length === 0) return false; b.selection.selectAll() },
    'list.escape': (e) => {
      const target = e.target as HTMLElement | null
      if (isTypingTarget(target)) return false
      if (closeSidePanelFrom(target)) return
      if (b && b.ticked.length && !o.pickerFor && !closable) b.selection.clear()
      else if (o.pickerFor) o.setPickerFor(null)
      else if (closable) o.setOpenId(null)
      // The details of an expanded row close before the selection clears (row-expand D1).
      else if (o.expanded && o.setExpanded) o.setExpanded(null)
      else o.onIdleEscape()
    },
    'list.tick': () => { if (!b || !row) return false; b.selection.toggle(row.id) },
    'list.extend-down': extend(1), 'list.extend-up': extend(-1),
    'list.move-up': move(-1), 'list.move-down': move(1), 'list.move-top': move('top'), 'list.move-bottom': move('bottom'),
    'list.actions': () => { if (!b || !(b.ticked.length || row)) return false; b.openActions() },
    'list.down': () => o.setSelected(o.rows[Math.min(o.rows.length - 1, idx + 1)]?.key ?? null),
    'list.up': () => o.setSelected(o.rows[Math.max(0, idx - 1)]?.key ?? null),
    // → shows the selected row's details, ← hides them (row-expand D1); these rows have no subtask tree.
    'list.expand': () => { if (!row || !o.setExpanded) return false; o.setExpanded(o.selected) },
    'list.collapse': () => { if (!row || !o.setExpanded || o.expanded !== o.selected) return false; o.setExpanded(null) },
    'list.open': (e) => {
      if (!row || isActivationTarget(e.target)) return false
      // The side panel shows the task first; Enter on the task it shows opens its page (task-side-panel D4).
      settleFollow()
      if (sidePanelDocks() && panelTaskId() === row.id) openTaskPage(row.id)
      else o.setOpenId(row.id)
    },
    'list.complete': () => {
      if (b?.ticked.length) { act(runBulk(b.ticked, { kind: 'complete' })); return }
      if (!row) return false
      act(completeWithUndo(row.id, !row.completed_at))
    },
    'list.wont-do': () => {
      if (b?.ticked.length) { act(runBulk(b.ticked, { kind: 'wont-do' })); return }
      if (!row) return false
      if (row.completed_at) {
        if (!isWontDo(row)) return false
        act(completeWithUndo(row.id, false))
        return
      }
      act(runBulk([row.id], { kind: 'wont-do' }))
    },
    'list.priority': (_event, _shortcut, chord) => {
      const priority = Number(chord.key) as Priority
      if (b?.ticked.length) { act(runBulk(b.ticked, { kind: 'priority', priority })); return }
      if (!row) return false
      act(priorityUndoable(row.id, priority))
    },
    'list.labels': () => {
      if (b?.ticked.length) { b.openActions('labels'); return }
      if (!row) return false
      o.setPickerFor(row.id)
    },
    // Date and project keys (date-and-move-keys): the actions menu's own date dialog and Move picker.
    'list.date': () => {
      if (b?.ticked.length) { openDateForTasks(b.ticked); return }
      if (!row) return false
      openDateForTasks([row.id])
    },
    'list.move': () => { if (!b || !(b.ticked.length || row)) return false; b.openActions('move') },
    'list.delete': () => {
      if (b?.ticked.length) { act(trashTicked(b.ticked)); return }
      if (!row) return false
      act(deleteWithUndo(row.id))
      o.setSelected(o.rows[idx + 1]?.key ?? o.rows[idx - 1]?.key ?? null)
    },
    'list.estimate': openWith(estimateFocus),
    // Start or stop tracking (time-tracking D5); a completed task offers no start.
    'list.track': () => { if (!row || !taskOn(row, 'time-tracking')) return false; act(toggleTracking(row.id, { canStart: !row.completed_at })) },
    'list.deadline': openWith(deadlineFocus),
    'list.defer': openWith(deferFocus),
    'list.blocked-by': openWith(blockedByFocus),
    // Park or un-park (someday-and-evening D5).
    'list.park': () => { if (!row) return false; act(row.start === 'someday' ? unparkWithUndo(row.id) : parkWithUndo(row.id)) },
    'list.evening': () => { if (!row) return false; act(eveningUndoable(row.id, !row.evening)) },
    ...o.extra,
  }, { paused: o.paused })
}
