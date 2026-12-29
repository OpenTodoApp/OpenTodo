// The way into and out of the task page (OpenSpec change task-full-page, design D2):
// opening a task from a list remembers where it was opened (the address, the page's
// name, the list's tasks in order, the scroll position), so the page can show "4 / 12",
// step to the next or previous task with j and k, and Esc returns to the same list
// with the same row selected at the same scroll position. Module state, like the
// panel slot: it survives the route change it causes and is dropped once the user
// goes anywhere other than a task page.
import { useSyncExternalStore } from 'react'
import { listState } from './listActions'
import { navigate, parseRoute } from './router'
import { selectTask } from './signals'
import { resettable } from '../lib/moduleState'
import { taskOpening } from './taskOpenHooks'

export interface TaskTrail {
  /** The address the task was opened from (path, query and hash). */
  from: string
  /** That page's name, for the breadcrumb and the phone's Back ("Today"). */
  label: string
  /** The tasks of that list in display order; the page counts and steps through them. */
  ids: string[]
  /** The content's scroll position when the task was opened. */
  scroll: number
  /** The opener was a task list, which selects a row it is handed on return. */
  list: boolean
  /** `history.length` right after the page was pushed: Esc can go back instead of forward. The page's own
   *  history entry is stamped with it too (`taskTrail` in its state), for when an overlay's marker entries
   *  (useBackToClose) have left forward entries behind and `history.length` no longer matches. */
  depth: number
}

/** A return in progress: the task to select and the scroll to restore once `from` shows. */
let returning: { from: string; id: string; scroll: number } | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((fn) => fn())

const TASK_PATH = /^\/task\//

/**
 * What a task page's history entry carries: the trail's depth, how many task pages were pushed
 * over its first, and where Back goes, which outlives a reload (iOS drops the page of an app
 * left in the background). The list's order is not kept: a reloaded page shows no place in it.
 */
interface PageEntry { taskTrail?: number; taskStep?: number; taskFrom?: Pick<TaskTrail, 'from' | 'label' | 'scroll' | 'list'> }

const entryState = (): PageEntry => (typeof history === 'undefined' ? null : history.state as PageEntry | null) ?? {}

/** The trail of the task page this document was reloaded on, from its history entry. */
export function trailFromEntry(): TaskTrail | null {
  const { taskTrail: depth, taskFrom } = entryState()
  return depth && taskFrom && TASK_PATH.test(location.pathname) ? { ...taskFrom, ids: [], depth } : null
}

/** Stamps the current entry: `step` task pages above the trail's first. */
function stampEntry(t: TaskTrail, step: number): void {
  const { from, label, scroll, list } = t
  const entry: PageEntry = { ...entryState(), taskTrail: t.depth, taskStep: step, taskFrom: { from, label, scroll, list } }
  history.replaceState(entry, '')
}

let trail: TaskTrail | null = trailFromEntry()
/** The task page shown last, for a return by the system's Back. */
let shownTask = ''

function content(): HTMLElement | null {
  return typeof document === 'undefined' ? null : document.getElementById('content')
}

/** The open page's name: its heading, else the phone bar's title. */
function pageLabel(): string {
  if (typeof document === 'undefined') return ''
  const el = document.querySelector<HTMLElement>('[data-page-title]') ?? document.querySelector<HTMLElement>('[data-phone-title]')
  // A view's heading is "Views" and the name in separate elements: keep a space between them.
  const crumb = el?.querySelector<HTMLElement>('[data-views-crumb]')
  if (crumb) return [...crumb.children].map((c) => c.textContent?.trim()).filter(Boolean).join(' ')
  return el?.textContent?.trim() ?? ''
}

/** The tasks on screen in order: the registered list's rows, else the rows in the document. */
function listedIds(): { ids: string[]; list: boolean } {
  const state = listState()
  if (state) return { ids: state.rows().filter((t) => !t.deleted_at).map((t) => t.id), list: true }
  if (typeof document === 'undefined') return { ids: [], list: false }
  const seen = new Set<string>()
  for (const el of document.querySelectorAll<HTMLElement>('[data-task-id]')) {
    const id = el.dataset.taskId
    if (id) seen.add(id)
  }
  return { ids: [...seen], list: false }
}

/** The page's address with its query (a filter's text), which is what Esc returns to. */
export function currentAddress(): string {
  return typeof location === 'undefined' ? '/' : `${location.pathname}${location.search}`
}

/**
 * Open a task as a page. From a list: remember the list and push the page. From the
 * task page, keeping the trail: the next or previous task (`step`) replaces the page,
 * any other task (a subtask, the parent) is pushed over it so Back returns to it
 * (GitHub issue 1952); Esc still returns to the list in one step. `origin` names the
 * list to return to when the task is opened from somewhere that is not one.
 */
export function openTaskPage(id: string, origin?: { from: string; label?: string }, step = false): void {
  taskOpening()
  const here = currentAddress()
  if (TASK_PATH.test(here)) {
    if (origin) trail = { from: origin.from, label: origin.label ?? '', ids: [], scroll: 0, list: true, depth: 0 }
    const was = entryState()
    navigate({ view: 'task', id }, { replace: step })
    // Stamp the new entry with how far it sits above the trail's first page, for Esc.
    if (trail && trail.depth > 0 && was.taskTrail === trail.depth && currentAddress() !== here && location.pathname === `/task/${id}`) {
      stampEntry(trail, (was.taskStep ?? 0) + (step ? 0 : 1))
    }
    emit()
    return
  }
  if (origin) {
    // Opened from outside a list (a reminder, the palette, a notification): Esc goes to the task's own list.
    trail = { from: origin.from, label: origin.label ?? '', ids: [], scroll: 0, list: true, depth: 0 }
    navigate({ view: 'task', id })
  } else {
    const { ids, list } = listedIds()
    trail = { from: here, label: pageLabel(), ids, scroll: content()?.scrollTop ?? 0, list, depth: 0 }
    navigate({ view: 'task', id })
    trail.depth = typeof history === 'undefined' ? 0 : history.length
    // Only once the page's entry is the current one (a navigation can wait for an overlay's Back to land).
    if (trail.depth > 0 && TASK_PATH.test(location.pathname)) stampEntry(trail, 0)
  }
  emit()
}

/** Where the open task sits in the trail's list: "4 / 12", or null when it is not listed there. */
export function trailPosition(id: string): { index: number; total: number } | null {
  if (!trail) return null
  const index = trail.ids.indexOf(id)
  return index < 0 ? null : { index, total: trail.ids.length }
}

/** The task before (-1) or after (+1) this one in the trail's list, or null at either end. */
export function trailNeighbour(id: string, step: 1 | -1): string | null {
  const pos = trailPosition(id)
  if (!pos || !trail) return null
  return trail.ids[pos.index + step] ?? null
}

/** Step to the next or previous task of the list; false at the end (nothing happens). */
export function stepTask(id: string, step: 1 | -1): boolean {
  const next = trailNeighbour(id, step)
  if (!next) return false
  openTaskPage(next, undefined, true)
  return true
}

/**
 * Leave the task page for the list it was opened from, with `id` selected there and
 * the list scrolled where it was. Without a trail (a shared link, a reload), `fallback`
 * runs instead: the task's own list.
 */
export function leaveTaskPage(id: string, fallback: () => void): void {
  const t = trail
  if (!t) { fallback(); return }
  returning = { from: t.from, id, scroll: t.scroll }
  if (t.list) selectTask.set(id)
  trail = null
  emit()
  // We are on a stamped entry, or the page was pushed over the list and only replaced since: the list's own
  // entry is behind it, past the task pages pushed over the first (a subtask, the parent) and any overlay's
  // released markers above them.
  const entry = entryState()
  const stamped = entry.taskTrail === t.depth
  const onPage = typeof history !== 'undefined' && t.depth > 0 && (stamped || history.length === t.depth)
  if (onPage) history.go(-1 - (stamped ? entry.taskStep ?? 0 : 0))
  else navigate(parseRoute(t.from))
}

/**
 * The shell calls this on every route change: a return finishes once its list shows
 * (scroll restored as the rows arrive, the selected row kept in view), and a trail is
 * dropped once the user goes anywhere other than a task page.
 */
export function settleTrail(address: string): void {
  if (TASK_PATH.test(address)) shownTask = decodeURIComponent(address.slice('/task/'.length).split(/[/?#]/)[0])
  const t = trail
  if (t && !TASK_PATH.test(address)) {
    trail = null
    emit()
    // The system's Back (Android's gesture, the browser's button) to the list the task
    // was opened from: the same return as the page's own Back (GitHub issue #2121).
    if (!returning && address === t.from) {
      if (t.list && shownTask) selectTask.set(shownTask)
      restoreScroll(t.scroll, shownTask)
    }
  }
  const r = returning
  if (!r) return
  returning = null
  if (address !== r.from) return
  restoreScroll(r.scroll, r.id)
}

/** Rows arrive from the local database a moment after the route: try for about a second. */
function restoreScroll(top: number, id: string): void {
  if (typeof requestAnimationFrame === 'undefined') return
  let frames = 0
  const tick = () => {
    const el = content()
    if (!el) return
    const row = el.querySelector<HTMLElement>(`[data-task-id="${CSS.escape(id)}"]`)
    if (el.scrollHeight - el.clientHeight >= top || row || frames > 60) {
      el.scrollTop = top
      row?.scrollIntoView?.({ block: 'nearest' })
      return
    }
    frames++
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}

/**
 * Whether the page now at `address` is the end of a task page's return to it: the page's
 * own back (`leaveTaskPage`) or the browser's Back to the address the task was opened
 * from, read while that page renders, before the shell settles the trail. A page that
 * restores something of its own on return (Statistics focusing the opened entry,
 * statistics-time-entries D4) asks this instead of keeping its own guess.
 */
export function returningTo(address: string): boolean {
  if (returning) return returning.from === address
  return !!trail && trail.from === address
}

export function taskTrail(): TaskTrail | null {
  return trail
}

export function useTaskTrail(): TaskTrail | null {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn) } }, () => trail, () => null)
}

/** Tests: forget the trail and any return in progress. */
export function resetTaskTrail(): void {
  trail = null
  returning = null
  emit()
}
resettable('taskTrail', resetTaskTrail)
