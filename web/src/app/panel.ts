// The shell's panel slot (OpenSpec change ux-overhaul, `app-shell` "The panel slot
// has an address", design D1). One occupant at a time: a custom occupant such as
// project activity, or a docked task. Views call `openTaskPanel` to open a task:
// since task-full-page (design D3) that opens the task page, unless the page on
// screen asked to keep tasks beside it (`setTaskSplit`, the Inbox's triage split)
// on a screen of at least 1024 px; then the task docks here, its id in `?task=`.
// `PanelHost`, rendered once by the shell, draws whatever is open. With the "Open tasks:
// In a side panel" preference (task-side-panel) every list keeps such a split too, of the
// kind `panel`: it is open or closed per device, and only an explicit open reopens it.
// With "In a dialog" (task-dialog) a task opened anywhere else shows in a centred dialog
// over the page from 1024 px instead of opening its page.
import { type ReactNode, useSyncExternalStore } from 'react'
import type { Task } from '../lib/types'
import { openTaskPage } from './taskTrail'
import { taskOpening } from './taskOpenHooks'
import { resettable } from '../lib/moduleState'
import { captureFocus } from '../ui'
import { readString, writeString } from '../lib/deviceStorage'
import { watchKeys } from './shortcuts/dispatch'

export type PanelOccupant =
  | { kind: 'task'; id: string; path: string }
  | { kind: 'custom'; key: string; path: string; render: () => ReactNode }

/** Hooks a list registers while mounted, so the panel's actions keep the list's follow-ups (parent prompt, archive offer). */
export interface PanelHandlers {
  toggleComplete?: (task: Task) => void
}

let occupant: PanelOccupant | null = null
let handlers: PanelHandlers = {}
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((fn) => fn())

const QUERY = 'task'

/**
 * The page a panel belongs to. The Calendar's Day, Week, Month, Quarter, Plan and Year,
 * at any date, are one page: the planning list stays open while the user moves through days
 * and switches range (time-blocking "Planning list and phone agenda", GitHub issue 350).
 */
export function panelPage(pathname: string): string {
  const first = pathname.split('/')[1]
  return first === 'day' || first === 'week' || first === 'month' || first === 'quarter' || first === 'plan' ? '/calendar' : pathname
}

function currentPath(): string {
  return panelPage(typeof location === 'undefined' ? '/' : location.pathname)
}

/** Keep `?task=<id>` in the address without touching the history stack or the other query parameters. */
function syncQuery(id: string | null): void {
  if (typeof history === 'undefined' || typeof location === 'undefined') return
  const params = new URLSearchParams(location.search)
  if (id) params.set(QUERY, id)
  else if (params.has(QUERY)) params.delete(QUERY)
  else return
  const q = params.toString()
  history.replaceState(history.state, '', `${location.pathname}${q ? `?${q}` : ''}${location.hash}`)
}

/**
 * The page on screen docks tasks beside its list instead of opening them as pages (set
 * while it is mounted). `empty` draws the slot while no task is docked: the Inbox's
 * "No task selected" (inbox-split D2); without it the slot stays closed.
 */
let split = false
let splitEmpty: (() => ReactNode) | null = null
/** `split`: the Inbox's and the triage's own split; `panel`: a list with the side panel (task-side-panel D2). */
export type SplitKind = 'split' | 'panel'
let splitKind: SplitKind = 'split'
export function setTaskSplit(on: boolean, empty?: () => ReactNode, kind: SplitKind = 'split'): () => void {
  split = on
  splitEmpty = on ? empty ?? null : null
  splitKind = on ? kind : 'split'
  if (typeof document !== 'undefined') document.documentElement.toggleAttribute('data-task-split', on)
  if (on) applyPanelWidth()
  emit()
  return () => {
    split = false
    splitEmpty = null
    splitKind = 'split'
    if (typeof document !== 'undefined') document.documentElement.removeAttribute('data-task-split')
    emit()
  }
}

/**
 * The side panel's open state (task-side-panel D4): kept on this device, open at first.
 * Only its Close (or Escape inside it) closes it; only an explicit open reopens it.
 */
export const SIDE_PANEL_CLOSED_KEY = 'opentodo.taskPanel.closed'
let sideOpen: boolean | null = null
export function sidePanelOpen(): boolean {
  if (sideOpen === null) {
    sideOpen = readString(SIDE_PANEL_CLOSED_KEY) !== '1'
  }
  return sideOpen
}
function setSidePanelOpen(open: boolean): void {
  if (sidePanelOpen() === open) return
  sideOpen = open
  writeString(SIDE_PANEL_CLOSED_KEY, open ? null : '1') // storage refused: the state holds for this session only
  emit()
}

/**
 * A docked panel's width (task-side-panel D3): CSS pixels on this device, never synced,
 * kept under `key` and set on the root as `cssVar`, which `:root[data-task-split]` (the
 * docked task) reads as `--panel-w` and bounds.
 */
export interface PanelWidthStore { key: string; cssVar: string }
export const PANEL_WIDTH_KEY = 'opentodo.taskPanel.width'
export const TASK_PANEL_WIDTH: PanelWidthStore = { key: PANEL_WIDTH_KEY, cssVar: '--task-panel-w' }
/** The calendar's planning list, docked (plan-list-resizable, GitHub issue #3234). */
export const PLAN_PANEL_WIDTH: PanelWidthStore = { key: 'opentodo.planPanel.width', cssVar: '--plan-panel-w' }
export function storedPanelWidth(store: PanelWidthStore = TASK_PANEL_WIDTH): number | null {
  const n = Number(readString(store.key))
  return Number.isFinite(n) && n > 0 ? n : null
}
/** Puts the width kept on this device on the root, as the panel opens. */
export function applyPanelWidth(store: PanelWidthStore = TASK_PANEL_WIDTH): void {
  setPanelWidth(storedPanelWidth(store), false, store)
}
/** Sets (a number) or forgets (null: the default width) a docked panel's width; `persist` keeps it on the device. */
export function setPanelWidth(px: number | null, persist = true, store: PanelWidthStore = TASK_PANEL_WIDTH): void {
  if (typeof document === 'undefined') return
  if (px) document.documentElement.style.setProperty(store.cssVar, `${Math.round(px)}px`)
  else document.documentElement.style.removeProperty(store.cssVar)
  if (!persist) return
  writeString(store.key, px ? String(Math.round(px)) : null) // storage refused: the width holds until the panel opens again
}

/** Where a task docks beside the list (tablet-layouts D2): 900 px, measured on the window. */
export const SPLIT_QUERY = '(min-width: 56.25rem)'
/** From 600 px a task opened on a split page is a sheet over the list rather than a page (tablet-layouts D2). */
export const SHEET_QUERY = '(min-width: 37.5rem)'
/**
 * Where the Inbox's own split keeps its empty pane (task-list-width D4): from 90 rem, the
 * step where the docked panel widens (`--panel-w`), a list keeps a comfortable width
 * beside "No task selected". Between 64 and 90 rem the pane appears only with a task.
 */
export const SPLIT_EMPTY_QUERY = '(min-width: 90rem)'
/** Where a task opens in a dialog over the page (task-dialog D2): 1024 px, measured on the window. */
const DIALOG_QUERY = '(min-width: 64rem)'
/** The account chose "In a dialog" (task-dialog D1): set by the shell's panel host as the preference loads or changes. */
let dialogChosen = false
export function setTaskDialogChosen(on: boolean): void {
  dialogChosen = on
}
/** The docked task shows in a dialog over the page rather than beside the list. */
let inDialog = false

function docks(): boolean {
  return split && typeof matchMedia !== 'undefined' && matchMedia(SPLIT_QUERY).matches
}

/** Whether a task opened now docks beside the list (a split page on a wide enough screen). */
export function taskSplitDocks(): boolean {
  return docks()
}

/** Whether the page on screen keeps the side panel (task-side-panel) and the screen is wide enough. */
export function sidePanelDocks(): boolean {
  return docks() && splitKind === 'panel'
}

/** The kind of split the page on screen keeps, or null. */
export function splitKindNow(): SplitKind | null {
  return split ? splitKind : null
}

/** What the slot shows while a split page has no task docked, or null (also while the side panel is closed). */
export function splitEmptyPane(): (() => ReactNode) | null {
  if (!split || (splitKind === 'panel' && !sidePanelOpen())) return null
  return splitEmpty
}

function dock(id: string, dialog = false): void {
  if (occupant?.kind === 'task' && occupant.id === id && inDialog === dialog) return
  // Opening from closed: where focus goes back to if the panel ends up covering the page.
  if (!occupant) rememberOpener()
  inDialog = dialog
  occupant = { kind: 'task', id, path: currentPath() }
  syncQuery(id)
  emit()
}

/**
 * The projected occurrence a series was opened from (series-occurrences D6): the
 * detail names its date under the title. Any other open replaces it.
 */
let projection: { id: string; date: string } | null = null

/** Open a task: as a page, or docked in the slot on a page that keeps a split (an explicit open reopens a closed side panel). */
export function openTaskPanel(id: string, projectedDate?: string): void {
  taskOpening()
  const next = projectedDate ? { id, date: projectedDate } : null
  if (next?.date !== projection?.date || next?.id !== projection?.id) { projection = next; emit() }
  if (!docks()) {
    // "In a dialog" from 1024 px (task-dialog D2): the page stays behind the task.
    if (dialogChosen && typeof matchMedia !== 'undefined' && matchMedia(DIALOG_QUERY).matches) { dock(id, true); return }
    // 600-899 px: the list keeps its place under a sheet from the end edge.
    if (split && typeof matchMedia !== 'undefined' && matchMedia(SHEET_QUERY).matches) { dock(id); return }
    openTaskPage(id)
    return
  }
  if (splitKind === 'panel') setSidePanelOpen(true)
  dock(id)
}

/**
 * A double-click's open (#3808): the task's page, or the dialog while "Open tasks: In a dialog"
 * shows tasks there, as the calendar's double-click does. Nothing docks beside a list here.
 */
export function openTaskWhole(id: string): void {
  if (dialogChosen && !docks() && typeof matchMedia !== 'undefined' && matchMedia(DIALOG_QUERY).matches) { openTaskPanel(id); return }
  openTaskPage(id)
}

/** The cursor moved (task-side-panel D4): the open side panel shows its task; a closed one stays closed. */
export function followTask(id: string): void {
  if (!sidePanelDocks() || !sidePanelOpen()) return
  dock(id)
}

let pendingFollow: { id: string; frame: number; timer: number } | null = null

// A held j or k repeats about thirty times a second: the panel waits until the key is let go,
// so the cursor moves at the keyboard's pace and the panel draws once, the task it stopped on.
// The dispatcher's keydown (the one window listener) says whether the key repeats, before the j or k runs.
let keyHeld = false
watchKeys((e) => { keyHeld = e.repeat })
if (typeof window !== 'undefined') {
  window.addEventListener('keyup', () => {
    if (!keyHeld) return
    keyHeld = false
    if (pendingFollow && !pendingFollow.frame) schedule(pendingFollow)
  }, true)
  window.addEventListener('blur', () => { keyHeld = false })
}

function schedule(p: { id: string; frame: number; timer: number }): void {
  p.frame = requestAnimationFrame(() => { p.timer = window.setTimeout(() => { pendingFollow = null; followTask(p.id) }, 0) })
}

/**
 * Follow the cursor once its move has been painted (#3629): a j or k paints the two rows
 * first, and a cursor that moves on before then skips the tasks it passed. While the key is
 * held, the follow waits for its release. Returns the cancel.
 */
export function followTaskAfterPaint(id: string): () => void {
  cancelFollow()
  const p = { id, frame: 0, timer: 0 }
  pendingFollow = p
  if (!keyHeld) schedule(p)
  return () => { if (pendingFollow === p) cancelFollow() }
}

function cancelFollow(): void {
  if (!pendingFollow) return
  cancelAnimationFrame(pendingFollow.frame)
  clearTimeout(pendingFollow.timer)
  pendingFollow = null
}

/** A follow still waiting for its paint happens now: Enter on the cursor's row reads the panel as it will be. */
export function settleFollow(): void {
  const p = pendingFollow
  if (!p) return
  cancelFollow()
  followTask(p.id)
}

/** The panel's Close (task-side-panel D4): on a side-panel page it also closes the panel until a task is opened again. */
export function closeTaskPanel(): void {
  if (sidePanelDocks()) setSidePanelOpen(false)
  closePanel()
}

/** Show something other than a task in the slot (project activity, history, the planning list). */
export function openPanel(key: string, render: () => ReactNode): void {
  if (!occupant) rememberOpener()
  inDialog = false
  occupant = { kind: 'custom', key, path: currentPath(), render }
  syncQuery(null)
  emit()
}

export function closePanel(): void {
  projection = null
  if (!occupant) return
  occupant = null
  inDialog = false
  const back = coveredSinceOpen ? focusBack : null
  focusBack = null
  focusFrom = null
  coveredSinceOpen = false
  syncQuery(null)
  emit()
  // After the page behind it is usable again: back to the row or button that opened it.
  if (back) requestAnimationFrame(back)
}

/** Close a panel opened for another page (the shell calls this on every route change). */
export function closePanelIfStale(pathname: string): void {
  if (occupant && occupant.path !== panelPage(pathname)) closePanel()
}

export function panelOccupant(): PanelOccupant | null {
  return occupant
}

export function panelTaskId(): string | null {
  return occupant?.kind === 'task' ? occupant.id : null
}

/** The list-side setter: a task id opens it, null closes the slot. */
export function setPanelTaskId(id: string | null, projectedDate?: string): void {
  if (id) openTaskPanel(id, projectedDate)
  else closePanel()
}

export function registerPanelHandlers(h: PanelHandlers): () => void {
  handlers = h
  emit()
  return () => {
    if (handlers === h) {
      handlers = {}
      emit()
    }
  }
}

export function panelHandlers(): PanelHandlers {
  return handlers
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function usePanel(): PanelOccupant | null {
  return useSyncExternalStore(subscribe, panelOccupant, () => null)
}

/** Whether the docked task shows in a dialog over the page (task-dialog). */
export function usePanelInDialog(): boolean {
  return useSyncExternalStore(subscribe, () => inDialog, () => false)
}

export function usePanelTaskId(): string | null {
  return useSyncExternalStore(subscribe, panelTaskId, () => null)
}

const hasTask = () => panelTaskId() !== null
/**
 * Whether the slot shows a task. A list reads this, not the id, so a side panel that follows
 * the cursor does not draw the whole list again on every move (row-click-modes D4).
 */
export function usePanelHasTask(): boolean {
  return useSyncExternalStore(subscribe, hasTask, () => false)
}

/** Whether the slot shows task `id`: only the row that gains or loses the panel draws again (state-fixes). */
export function useIsPanelTask(id: string): boolean {
  return useSyncExternalStore(subscribe, () => panelTaskId() === id, () => false)
}

/** Calls `fn` with the docked task's id and the one before it whenever it changes, without a render (row-click-modes D4). */
export function watchPanelTaskId(fn: (id: string | null, was: string | null) => void): () => void {
  let last = panelTaskId()
  return subscribe(() => {
    const id = panelTaskId()
    if (id === last) return
    const was = last
    last = id
    fn(id, was)
  })
}

/** The projected date the task `id` was opened from, if it was opened from a projection. */
export function usePanelProjection(id: string | undefined): string | null {
  return useSyncExternalStore(subscribe, () => (id && projection?.id === id ? projection.date : null), () => null)
}

/** The split page's empty pane, following `setTaskSplit`. */
export function useSplitEmptyPane(): (() => ReactNode) | null {
  return useSyncExternalStore(subscribe, splitEmptyPane, () => null)
}

export function usePanelHandlers(): PanelHandlers {
  return useSyncExternalStore(subscribe, panelHandlers, () => handlers)
}

/**
 * Whether a task's panel is on screen and as wide as the page (below 48 rem, a sheet over
 * the list): the shell makes the page behind it inert while it is (accessibility-aa, 2.4.11
 * Focus not obscured). Set by the mounted panel itself, so a panel still loading or one that
 * failed to render never leaves the page inert.
 */
let covering = false
/**
 * Where focus goes back to when a panel that covered the page closes: captured once, when the
 * slot opens from closed (the row or button that opened it), so switching tasks in the panel
 * or resizing while it is open keeps it.
 */
let focusBack: (() => void) | null = null
let focusFrom: Element | null = null
let coveredSinceOpen = false
function rememberOpener(): void {
  if (typeof document === 'undefined') return
  const active = document.activeElement
  focusFrom = active && active !== document.body ? active : null
  focusBack = captureFocus()
}
/**
 * The panel `el` starts or stops covering the page. Opened from a dialog or a menu that has
 * closed since, the remembered opener is gone or inside that overlay: the element focus went
 * back to (its trigger) is the one to return to.
 */
export function setPanelCovering(on: boolean, el?: Element): void {
  if (on && typeof document !== 'undefined') {
    const active = document.activeElement
    const stale = !focusFrom || !focusFrom.isConnected || !!focusFrom.closest('[data-overlay], [data-overlay-root]')
    if (stale && active && active !== document.body && !el?.contains(active)) rememberOpener()
  }
  if (on) coveredSinceOpen = true
  if (covering === on) return
  covering = on
  emit()
}
export function usePanelCovering(): boolean {
  return useSyncExternalStore(subscribe, () => covering, () => false)
}

/** Tests: forget the occupant and the handlers between cases. */
export function resetPanel(): void {
  occupant = null
  handlers = {}
  split = false
  splitEmpty = null
  splitKind = 'split'
  sideOpen = null
  dialogChosen = false
  inDialog = false
  projection = null
  covering = false
  focusBack = null
  focusFrom = null
  coveredSinceOpen = false
  keyHeld = false
  emit()
}
resettable('panel', resetPanel)

/** The page's split kind, following `setTaskSplit`. */
export function useSplitKind(): SplitKind | null {
  return useSyncExternalStore(subscribe, splitKindNow, () => null)
}

/** Whether the side panel is open on this device (task-side-panel D4). */
export function useSidePanelOpen(): boolean {
  return useSyncExternalStore(subscribe, sidePanelOpen, () => true)
}

/** The key of the custom occupant in the slot, or null (a task or nothing). */
export function usePanelOccupantKey(): string | null {
  const o = usePanel()
  return o?.kind === 'custom' ? o.key : null
}
