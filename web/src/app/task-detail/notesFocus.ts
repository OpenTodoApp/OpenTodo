// The task whose notes take the caret: Shift+Enter in a row's title editor saves and starts
// the notes, as it does in quick add (#4096). The panel may be open on the task already (it
// follows the selection) or open after the ask, so the ask waits until a draw of the notes
// takes it.

import { resettable } from '../../lib/moduleState'

let wanted: string | null = null
resettable('notesFocus', () => { wanted = null })
const listeners = new Set<() => void>()

/** Asks that `id`'s notes take the caret, now if they are drawn, else when they are. */
export function focusNotesNext(id: string | null): void {
  wanted = id
  for (const fn of listeners) fn()
}

/** Whether `id`'s notes should take the caret; read while drawing, used up with `notesFocusTaken`. */
export function notesFocusWanted(id: string): boolean { return wanted === id }

export function notesFocusTaken(id: string): void { if (wanted === id) wanted = null }

export function onNotesFocus(fn: () => void): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
