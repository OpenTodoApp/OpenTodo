// The notes left open as tabs over the docked note (OpenSpec change notes-foglio, design D3):
// at most five ids on this device, most recently opened last. Opening a note adds it, or
// keeps its place when it is already open; closing one removes it.
import { readJSON, writeString } from './deviceStorage'
import { resettable } from './moduleState'

export const NOTE_TABS_KEY = 'opentodo:note-tabs'
export const MAX_NOTE_TABS = 5

const accept = (v: unknown): string[] | null => (Array.isArray(v) && v.every((x) => typeof x === 'string') ? v.slice(-MAX_NOTE_TABS) : null)

let tabs: readonly string[] | null = null
const listeners = new Set<() => void>()
resettable('noteTabs', () => { tabs = null })

function write(next: readonly string[]): void {
  tabs = next
  writeString(NOTE_TABS_KEY, JSON.stringify(next))
  for (const l of listeners) l()
}

/** The open tabs, oldest first. */
export function noteTabs(): readonly string[] {
  return (tabs ??= readJSON<string[]>(NOTE_TABS_KEY, [], accept))
}

export function subscribeNoteTabs(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Opens `id` as a tab: a new one goes last, dropping the oldest past five. */
export function openNoteTab(id: string): void {
  const cur = noteTabs()
  if (cur.includes(id)) return
  write([...cur, id].slice(-MAX_NOTE_TABS))
}

/** Closes `id`; returns the tab to show next (the one after it, else before it), or null. */
export function closeNoteTab(id: string): string | null {
  const cur = noteTabs()
  const at = cur.indexOf(id)
  if (at < 0) return null
  const next = cur.filter((x) => x !== id)
  write(next)
  return next[at] ?? next[at - 1] ?? null
}
