// Collapsed tree rows, per device: a project's list, the Inbox, Today and Upcoming
// with Nest subtasks, and a saved view with Nest subtasks share one set of ids. One store
// for the page, so every list that reads it (the web list, a native list's view) sees one
// fold at once (native-lists-polish D2).
import { useSyncExternalStore } from 'react'
import { readJSON, writeJSON } from '../../lib/deviceStorage'
import { resettable } from '../../lib/moduleState'

const COLLAPSE_KEY = 'opentodo.collapsed'

let collapsed: Set<string> | null = null
const listeners = new Set<() => void>()
// Read again from storage after a reset (each test, improvement plan T1).
resettable('collapsedRows', () => { collapsed = null })

function current(): Set<string> {
  collapsed ??= new Set(readJSON<string[]>(COLLAPSE_KEY, [], (v) => (Array.isArray(v) ? v as string[] : null)))
  return collapsed
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    // Nothing reads it now: the next list reads the device's value afresh, as one mounting did before.
    if (listeners.size === 0) collapsed = null
  }
}

/** Folds (true) or opens (false) a row's subtasks, or flips it without `force`. */
export function toggleCollapsed(id: string, force?: boolean): void {
  const next = new Set(current())
  const want = force ?? !next.has(id)
  if (want === next.has(id)) return
  if (want) next.add(id)
  else next.delete(id)
  collapsed = next
  writeJSON(COLLAPSE_KEY, [...next]) // per-device convenience only; losing it is harmless
  for (const l of listeners) l()
}

/** Folds (true) or opens (false) many rows at once: a project's Collapse all subtasks and Expand all subtasks (#3707). */
export function setCollapsed(ids: readonly string[], on: boolean): void {
  const next = new Set(current())
  for (const id of ids) { if (on) next.add(id); else next.delete(id) }
  collapsed = next
  writeJSON(COLLAPSE_KEY, [...next])
  for (const l of listeners) l()
}

/** Collapsed tree rows (and the open Blocked group), per device. */
export function useCollapsedRows() {
  return { collapsed: useSyncExternalStore(subscribe, current), toggleCollapsed }
}
