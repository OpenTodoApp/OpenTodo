// The week in notes (OpenSpec change week-in-notes): the notes written or changed in the
// last seven days, and the text the assistant reads about them. Pure over local rows, so
// the review step can count them offline; the turn itself needs the assistant (D1, D2).
import { addDaysISO, logicalDay } from './dates'
import { noteText } from './noteList'
import { noteChanged } from './resurface'
import type { Note } from './types'

/** Days the week covers, today included. */
export const WEEK_DAYS = 7
/** The most text sent about one note, and about all of them (D2). */
export const MAX_NOTE_CHARS = 3000
export const MAX_WEEK_CHARS = 24000

/** The live notes that changed in the last seven days up to `today`, newest first; not templates or shelved notes (D1). */
export function weekNotes(notes: readonly Note[], today: string): Note[] {
  const from = addDaysISO(today, -(WEEK_DAYS - 1))
  return notes
    .filter((n) => !n.deleted_at && !n.template && !n.shelved_at && logicalDay(noteChanged(n)) >= from && (n.title.trim() || noteText(n).trim()))
    .sort((a, b) => noteChanged(b) - noteChanged(a) || (a.id < b.id ? -1 : 1))
}

/**
 * The notes as one pasted text (D2): each under "## title (?note=id)", its text cut at
 * MAX_NOTE_CHARS; notes past MAX_WEEK_CHARS are left out and counted at the end.
 */
export function weekPaste(notes: readonly Note[], untitled: string): string {
  const parts: string[] = []
  let size = 0
  let left = 0
  for (const n of notes) {
    const text = noteText(n)
    const body = text.length > MAX_NOTE_CHARS ? `${text.slice(0, MAX_NOTE_CHARS)}…` : text
    const part = `## ${n.title.trim() || untitled} (?note=${n.id})\n${body}`
    if (size + part.length > MAX_WEEK_CHARS) { left++; continue }
    parts.push(part)
    size += part.length + 2
  }
  if (left) parts.push(`(${left} more notes left out.)`)
  return parts.join('\n\n')
}

/** The first and last day of the week ending `today`. */
export function weekRange(today: string): { from: string; to: string } {
  return { from: addDaysISO(today, -(WEEK_DAYS - 1)), to: today }
}
