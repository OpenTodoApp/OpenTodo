// The Resurface row's dot in the Notes space (OpenSpec change notes-resurface, D2):
// shown while today's few still hold a note. Local rows only, so it is right offline.
import { useMemo } from 'react'
import { logicalToday } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { useResurfaceRows, useUserPrefsRow } from '../../lib/localData'
import { useNoteRowsLoaded } from '../../lib/noteRows'
import { dueNotes, notesPerDay, todaysNotes } from '../../lib/resurface'
import { StatusDot } from '../../ui'

export function ResurfaceDot() {
  const notes = useNoteRowsLoaded()
  const rows = useResurfaceRows()
  const prefs = useUserPrefsRow()
  const n = useMemo(() => (notes && rows && prefs !== undefined ? todaysNotes(notes, rows, logicalToday(), notesPerDay(prefs)).length : 0), [notes, rows, prefs])
  return n ? <StatusDot label={t('{count, plural, one {# note waiting} other {# notes waiting}}', { count: n })} data-resurface-dot /> : null
}

/** Every due note not decided today, for the weekly review's Notes step (D7); 0 while Resurface is off or loading. */
export function useNotesDue(): number {
  const notes = useNoteRowsLoaded()
  const rows = useResurfaceRows()
  const prefs = useUserPrefsRow()
  return useMemo(() => (notes && rows && prefs !== undefined && notesPerDay(prefs) > 0 ? dueNotes(notes, rows, logicalToday()).length : 0), [notes, rows, prefs])
}
