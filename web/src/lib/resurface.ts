// Resurface (OpenSpec change notes-resurface): which notes come back today, and the
// changes each decision writes. Pure over local rows (D2), so it works offline; the
// decisions are one batch each with one Undo (D3).
import type { ProposedChange } from './assistantTypes'
import { addDaysISO, daysBetweenISO, logicalDay } from './dates'
import { currentLocale } from './i18n/catalog'
import { t } from './i18n'
import { updatedOf } from './noteList'
import type { Note, Resurface, UserPrefs } from './types'

/** Days until a kept note comes back, by step (D3): 3, then 7, 30 and 90 from then on. */
export const RESURFACE_INTERVALS = [3, 7, 30, 90] as const
/** Notes per day when the setting is unset or unreadable (D6). */
export const NOTES_PER_DAY_DEFAULT = 5
/** The choices Settings offers; 0 is Off. */
export const NOTES_PER_DAY_CHOICES = [3, 5, 10, 20] as const

/** Notes per day from the synced preference: 0 = off; a value outside 0 to 20 reads as the default. */
export function notesPerDay(prefs: Pick<UserPrefs, 'notes_per_day'> | null | undefined): number {
  const n = prefs?.notes_per_day
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 20 ? n : NOTES_PER_DAY_DEFAULT
}

const CONTENT = ['title', 'notes_doc', 'description', 'labels', 'project_id']

/** When the note last changed (Unix ms), as the Notes page reads it. */
export const noteChanged = (n: Note): number => updatedOf(n._clock, CONTENT) || n.created_at || 0

/** Whether Resurface may ever bring the note back: a live note that is not shelved, a template or a daily note. */
export function resurfaceable(n: Note): boolean {
  return !n.deleted_at && !n.shelved_at && !n.template && !n.day
}

/** A due note and why it is due. */
export interface DueNote {
  note: Note
  /** The day it became due: the record's next day, or the day it last changed. */
  day: string
  /** No record yet and changed yesterday: these come first. */
  fresh: boolean
}

/**
 * Every due note not decided today, in queue order (D2): notes without a record that
 * changed yesterday first, then the rest by due day, oldest first; ties by id.
 */
export function dueNotes(notes: readonly Note[], rows: ReadonlyMap<string, Resurface>, today: string): DueNote[] {
  const yesterday = addDaysISO(today, -1)
  const out: DueNote[] = []
  for (const note of notes) {
    if (!resurfaceable(note)) continue
    const row = rows.get(note.id)
    if (row?.seen_day === today) continue
    if (row?.next_day) {
      if (row.next_day <= today) out.push({ note, day: row.next_day, fresh: false })
      continue
    }
    const day = logicalDay(noteChanged(note))
    if (day < today) out.push({ note, day, fresh: day === yesterday })
  }
  return out.sort((a, b) => Number(b.fresh) - Number(a.fresh) || (a.day < b.day ? -1 : a.day > b.day ? 1 : 0) || (a.note.id < b.note.id ? -1 : 1))
}

/** How many notes were decided on today. */
export function decidedToday(rows: Iterable<Resurface>, today: string): number {
  let n = 0
  for (const r of rows) if (r.seen_day === today) n++
  return n
}

/** Today's few (D2): the first notes of the queue, up to notes per day less today's decisions. */
export function todaysNotes(notes: readonly Note[], rows: ReadonlyMap<string, Resurface>, today: string, perDay: number): Note[] {
  const room = Math.max(0, perDay - decidedToday(rows.values(), today))
  return room ? dueNotes(notes, rows, today).slice(0, room).map((d) => d.note) : []
}

/** The record a Keep writes (D3): one step further along, due again after its interval. */
export function keptRow(row: Resurface | undefined, today: string): { next_day: string; step: number; seen_day: string; days: number } {
  const step = row?.next_day ? Math.min(RESURFACE_INTERVALS.length - 1, (row.step ?? 0) + 1) : 0
  const days = RESURFACE_INTERVALS[step]
  return { next_day: addDaysISO(today, days), step, seen_day: today, days }
}

const UNSET: Pick<Resurface, 'next_day' | 'step' | 'seen_day'> = { next_day: '', step: 0, seen_day: '' }

/**
 * The change that writes a record's fields. A missing record reads as its defaults, so
 * the Undo of a first decision writes them back (the entity has no Trash).
 */
export function rowChange(noteId: string, row: Resurface | undefined, patch: Partial<Pick<Resurface, 'next_day' | 'step' | 'seen_day'>>): ProposedChange {
  const was = { ...UNSET, ...row }
  const base = Object.fromEntries(Object.keys(patch).map((f) => [f, was[f as keyof typeof UNSET]]))
  return { entity: 'resurface', entityId: noteId, patch, base }
}

/** "8 months ago", "yesterday": when the note was written, in the app's language. */
export function writtenAgo(createdMs: number, today: string): string {
  const days = daysBetweenISO(logicalDay(createdMs), today)
  const rtf = new Intl.RelativeTimeFormat(currentLocale(), { numeric: 'auto' })
  if (days < 1) return t('Today')
  if (days < 14) return rtf.format(-days, 'day')
  if (days < 60) return rtf.format(-Math.round(days / 7), 'week')
  if (days < 365) return rtf.format(-Math.round(days / 30), 'month')
  return rtf.format(-Math.round(days / 365), 'year')
}
