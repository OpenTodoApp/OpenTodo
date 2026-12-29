// A project's notes for the native list (OpenSpec change project-notes-native, design D1, D2):
// the rows of the web page's Notes group (ProjectNotesGroup) as the list view's end cards,
// each a note's title and when it changed, opening the note; past the first few, one more
// card opens Notes narrowed to the project. Nothing about notes is decided in Swift or Kotlin.
import { t } from '../../lib/i18n'
import type { Note, Project } from '../../lib/types'
import { firstLineOf } from '../../lib/noteCapture'
import { collectionPath } from '../notes/noteCollections'
import { PROJECT_NOTES_SHOWN, projectNotes } from '../ProjectNotesGroup'
import { routePath } from '../router'
import { relativeLabel } from '../task-detail/RelativeTime'

interface Formatter { formatInstant: (ms: number, kind: 'date' | 'datetime') => string }

export function projectNoteCards(notes: readonly Note[], project: Pick<Project, 'id'>, dt: Formatter, now = Date.now()): { rows: { title: string; summary: string; route: string }[]; all?: { title: string; route: string } } | undefined {
  const entries = projectNotes(notes, project.id)
  if (entries.length === 0) return undefined
  const rows = entries.slice(0, PROJECT_NOTES_SHOWN).map((e) => ({
    title: e.title.trim() || firstLineOf(e.text) || t('Untitled note'),
    summary: e.updated ? `${t('Note')} · ${relativeLabel(e.updated, now, (ms) => dt.formatInstant(ms, 'date'))}` : t('Note'),
    route: routePath({ view: 'notes', id: e.id }),
  }))
  return entries.length > PROJECT_NOTES_SHOWN ? { rows, all: { title: t('Show all ({n})', { n: entries.length }), route: collectionPath(project.id) } } : { rows }
}
